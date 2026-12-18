from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, require_roles
from app.db.database import get_db
from app.models.recovery import RecoveryExecution, RecoveryPolicy
from app.models.server import Server
from app.models.user import User
from app.schemas.recovery import (
    RecoveryExecutionOut,
    RecoveryPolicyCreate,
    RecoveryPolicyOut,
    RecoveryPolicyUpdate,
    RecoveryTriggerRequest,
)
from app.services.activity_service import log_activity
from app.services.recovery_service import (
    RecoveryValidationError,
    create_recovery_execution,
    execute_recovery,
)


router = APIRouter(prefix="/api/recovery", tags=["recovery"])


@router.get("/policies", response_model=list[RecoveryPolicyOut])
def list_policies(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[RecoveryPolicyOut]:
    items = db.query(RecoveryPolicy).order_by(RecoveryPolicy.id.asc()).all()
    return [RecoveryPolicyOut.model_validate(p) for p in items]


@router.post("/policies", response_model=RecoveryPolicyOut, status_code=status.HTTP_201_CREATED)
def create_policy(
    payload: RecoveryPolicyCreate,
    request: Request,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> RecoveryPolicyOut:
    if payload.server_id is not None:
        srv = db.query(Server).filter(Server.id == payload.server_id).first()
        if srv is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")

    policy = RecoveryPolicy(**payload.model_dump())
    db.add(policy)
    db.commit()
    db.refresh(policy)

    log_activity(
        db,
        category="recovery",
        action="policy.create",
        message=f"Created recovery policy '{policy.name}'",
        user_id=current_user.id,
        server_id=policy.server_id,
        ip_address=get_client_ip(request),
    )
    return RecoveryPolicyOut.model_validate(policy)


@router.patch("/policies/{policy_id}", response_model=RecoveryPolicyOut)
def update_policy(
    policy_id: int,
    payload: RecoveryPolicyUpdate,
    request: Request,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> RecoveryPolicyOut:
    policy = db.query(RecoveryPolicy).filter(RecoveryPolicy.id == policy_id).first()
    if policy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Policy not found")

    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(policy, k, v)
    db.commit()
    db.refresh(policy)

    log_activity(
        db,
        category="recovery",
        action="policy.update",
        message=f"Updated recovery policy '{policy.name}'",
        user_id=current_user.id,
        ip_address=get_client_ip(request),
    )
    return RecoveryPolicyOut.model_validate(policy)


@router.delete("/policies/{policy_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_policy(
    policy_id: int,
    request: Request,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> None:
    policy = db.query(RecoveryPolicy).filter(RecoveryPolicy.id == policy_id).first()
    if policy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Policy not found")
    name = policy.name
    db.delete(policy)
    db.commit()
    log_activity(
        db,
        category="recovery",
        action="policy.delete",
        message=f"Deleted recovery policy '{name}'",
        user_id=current_user.id,
        ip_address=get_client_ip(request),
    )


@router.get("/executions", response_model=list[RecoveryExecutionOut])
def list_executions(
    status_filter: str | None = Query(default=None, alias="status"),
    server_id: int | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[RecoveryExecutionOut]:
    query = db.query(RecoveryExecution)
    if status_filter:
        query = query.filter(RecoveryExecution.status == status_filter)
    if server_id is not None:
        query = query.filter(RecoveryExecution.server_id == server_id)
    items = query.order_by(RecoveryExecution.created_at.desc()).limit(limit).all()
    return [RecoveryExecutionOut.model_validate(e) for e in items]


@router.post("/trigger", response_model=RecoveryExecutionOut, status_code=status.HTTP_201_CREATED)
async def trigger_recovery(
    payload: RecoveryTriggerRequest,
    request: Request,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> RecoveryExecutionOut:
    server = db.query(Server).filter(Server.id == payload.server_id).first()
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")

    try:
        execution = create_recovery_execution(
            db,
            server=server,
            action_type=payload.action_type,
            target_service=payload.target_service,
            incident_id=payload.incident_id,
            requested_by=current_user.id,
            require_approval_override=payload.require_approval,
        )
    except RecoveryValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    log_activity(
        db,
        category="recovery",
        action="recovery.trigger",
        message=f"Triggered {payload.action_type} on '{server.name}' ({execution.status})",
        user_id=current_user.id,
        server_id=server.id,
        ip_address=get_client_ip(request),
    )

    if execution.status == "approved":
        execution = await execute_recovery(db, execution, server)

    return RecoveryExecutionOut.model_validate(execution)


@router.post("/executions/{execution_id}/approve", response_model=RecoveryExecutionOut)
async def approve_execution(
    execution_id: int,
    request: Request,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> RecoveryExecutionOut:
    execution = db.query(RecoveryExecution).filter(RecoveryExecution.id == execution_id).first()
    if execution is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Execution not found")
    if execution.status != "pending_approval":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot approve execution in status '{execution.status}'",
        )

    server = db.query(Server).filter(Server.id == execution.server_id).first()
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")

    execution.status = "approved"
    execution.approved_by = current_user.id
    execution.approved_at = datetime.now(timezone.utc)
    db.commit()

    log_activity(
        db,
        category="recovery",
        action="recovery.approve",
        message=f"Approved recovery execution #{execution.id} ({execution.action_type})",
        user_id=current_user.id,
        server_id=server.id,
        ip_address=get_client_ip(request),
    )

    execution = await execute_recovery(db, execution, server)
    return RecoveryExecutionOut.model_validate(execution)


@router.post("/executions/{execution_id}/reject", response_model=RecoveryExecutionOut)
def reject_execution(
    execution_id: int,
    request: Request,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> RecoveryExecutionOut:
    execution = db.query(RecoveryExecution).filter(RecoveryExecution.id == execution_id).first()
    if execution is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Execution not found")
    if execution.status != "pending_approval":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot reject execution in status '{execution.status}'",
        )

    execution.status = "rejected"
    execution.approved_by = current_user.id
    execution.approved_at = datetime.now(timezone.utc)
    execution.completed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(execution)

    log_activity(
        db,
        category="recovery",
        action="recovery.reject",
        message=f"Rejected recovery execution #{execution.id}",
        user_id=current_user.id,
        server_id=execution.server_id,
        ip_address=get_client_ip(request),
    )
    return RecoveryExecutionOut.model_validate(execution)
