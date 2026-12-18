from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, require_roles
from app.core.security import encrypt_secret
from app.db.database import get_db
from app.models.server import Server
from app.models.user import User
from app.schemas.monitoring import ServerMetricOut
from app.schemas.server import ServerCreate, ServerOut, ServerUpdate, SSHTestResult
from app.services.activity_service import log_activity
from app.services.incident_service import evaluate_connectivity_failure, evaluate_metric_incidents
from app.services.monitoring_service import collect_server_metrics, test_server_ssh
from app.services.recovery_service import evaluate_recovery_policies


router = APIRouter(prefix="/api/servers", tags=["servers"])


def _to_server_out(server: Server) -> ServerOut:
    out = ServerOut.model_validate(server)
    out.has_credential = bool(server.encrypted_credential)
    return out


@router.get("", response_model=list[ServerOut])
def list_servers(
    search: str | None = Query(default=None),
    environment: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ServerOut]:
    query = db.query(Server)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Server.name.ilike(pattern),
                Server.hostname.ilike(pattern),
                Server.ip_address.ilike(pattern),
            )
        )
    if environment:
        query = query.filter(Server.environment == environment)
    if status_filter:
        query = query.filter(Server.status == status_filter)

    servers = query.order_by(Server.id.asc()).all()
    return [_to_server_out(s) for s in servers]


@router.post("", response_model=ServerOut, status_code=status.HTTP_201_CREATED)
def create_server(
    payload: ServerCreate,
    request: Request,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> ServerOut:
    if db.query(Server).filter(Server.name == payload.name).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Server name already exists")

    server = Server(
        name=payload.name,
        hostname=payload.hostname,
        ip_address=payload.ip_address,
        ssh_port=payload.ssh_port,
        ssh_username=payload.ssh_username,
        auth_type=payload.auth_type,
        encrypted_credential=encrypt_secret(payload.credential) if payload.credential else "",
        environment=payload.environment,
        status="unknown",
        description=payload.description,
        tags=payload.tags,
        managed_services=payload.managed_services,
        protected_services=payload.protected_services,
        server_metadata=payload.server_metadata,
        monitoring_enabled=payload.monitoring_enabled,
        monitoring_interval_sec=payload.monitoring_interval_sec,
        cpu_threshold=payload.cpu_threshold,
        memory_threshold=payload.memory_threshold,
        disk_threshold=payload.disk_threshold,
        created_by=current_user.id,
    )
    db.add(server)
    db.commit()
    db.refresh(server)

    log_activity(
        db,
        category="server",
        action="server.create",
        message=f"Added server '{server.name}' ({server.ip_address})",
        user_id=current_user.id,
        server_id=server.id,
        ip_address=get_client_ip(request),
    )
    return _to_server_out(server)


@router.get("/{server_id}", response_model=ServerOut)
def get_server(
    server_id: int,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ServerOut:
    server = db.query(Server).filter(Server.id == server_id).first()
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")
    return _to_server_out(server)


@router.patch("/{server_id}", response_model=ServerOut)
def update_server(
    server_id: int,
    payload: ServerUpdate,
    request: Request,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> ServerOut:
    server = db.query(Server).filter(Server.id == server_id).first()
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")

    update_data = payload.model_dump(exclude_unset=True)
    credential = update_data.pop("credential", None)
    if credential is not None and credential != "":
        server.encrypted_credential = encrypt_secret(credential)

    for key, value in update_data.items():
        setattr(server, key, value)

    db.commit()
    db.refresh(server)

    log_activity(
        db,
        category="server",
        action="server.update",
        message=f"Updated server '{server.name}'",
        user_id=current_user.id,
        server_id=server.id,
        ip_address=get_client_ip(request),
    )
    return _to_server_out(server)


@router.delete("/{server_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_server(
    server_id: int,
    request: Request,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> None:
    server = db.query(Server).filter(Server.id == server_id).first()
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")

    name = server.name
    db.delete(server)
    db.commit()

    log_activity(
        db,
        category="server",
        action="server.delete",
        message=f"Deleted server '{name}'",
        user_id=current_user.id,
        ip_address=get_client_ip(request),
    )


@router.post("/{server_id}/test-ssh", response_model=SSHTestResult)
async def test_ssh(
    server_id: int,
    request: Request,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> SSHTestResult:
    server = db.query(Server).filter(Server.id == server_id).first()
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")

    result = await test_server_ssh(server)
    log_activity(
        db,
        category="monitoring",
        action="server.test_ssh",
        message=f"SSH test for '{server.name}': {'reachable' if result['reachable'] else 'unreachable'}",
        user_id=current_user.id,
        server_id=server.id,
        ip_address=get_client_ip(request),
    )
    return SSHTestResult(**result)


@router.post("/{server_id}/collect", response_model=ServerMetricOut | None)
async def collect_now(
    server_id: int,
    request: Request,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> ServerMetricOut | None:
    server = db.query(Server).filter(Server.id == server_id).first()
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")

    metric = await collect_server_metrics(db, server)
    if metric is None:
        new_incidents = await evaluate_connectivity_failure(db, server, server.last_error)
        if new_incidents:
            await evaluate_recovery_policies(db, server, new_incidents)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=server.last_error or "Failed to collect metrics over SSH",
        )

    new_incidents = await evaluate_metric_incidents(db, server, metric)
    if new_incidents:
        await evaluate_recovery_policies(db, server, new_incidents)

    log_activity(
        db,
        category="monitoring",
        action="server.collect",
        message=f"Collected metrics for '{server.name}'",
        user_id=current_user.id,
        server_id=server.id,
        ip_address=get_client_ip(request),
    )
    return ServerMetricOut.model_validate(metric)
