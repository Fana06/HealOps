from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, require_roles
from app.db.database import get_db
from app.models.incident import Incident, NotificationChannel
from app.models.user import User
from app.schemas.incident import (
    IncidentOut,
    IncidentResolveRequest,
    NotificationChannelCreate,
    NotificationChannelOut,
)
from app.services.activity_service import log_activity


router = APIRouter(prefix="/api", tags=["incidents"])


@router.get("/incidents", response_model=list[IncidentOut])
def list_incidents(
    status_filter: str | None = Query(default=None, alias="status"),
    severity: str | None = Query(default=None),
    server_id: int | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[IncidentOut]:
    query = db.query(Incident)
    if status_filter:
        query = query.filter(Incident.status == status_filter)
    if severity:
        query = query.filter(Incident.severity == severity)
    if server_id is not None:
        query = query.filter(Incident.server_id == server_id)

    items = query.order_by(Incident.last_seen_at.desc()).limit(limit).all()
    return [IncidentOut.model_validate(i) for i in items]


@router.get("/incidents/{incident_id}", response_model=IncidentOut)
def get_incident(
    incident_id: int,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> IncidentOut:
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if inc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    return IncidentOut.model_validate(inc)


@router.post("/incidents/{incident_id}/acknowledge", response_model=IncidentOut)
def acknowledge_incident(
    incident_id: int,
    request: Request,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> IncidentOut:
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if inc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    if inc.status == "resolved":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Incident is already resolved")

    inc.status = "acknowledged"
    inc.acknowledged_by = current_user.id
    inc.acknowledged_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(inc)

    log_activity(
        db,
        category="incident",
        action="incident.acknowledge",
        message=f"Acknowledged incident #{inc.id}: {inc.title}",
        user_id=current_user.id,
        server_id=inc.server_id,
        ip_address=get_client_ip(request),
    )
    return IncidentOut.model_validate(inc)


@router.post("/incidents/{incident_id}/resolve", response_model=IncidentOut)
def resolve_incident(
    incident_id: int,
    payload: IncidentResolveRequest,
    request: Request,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> IncidentOut:
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if inc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")

    inc.status = "resolved"
    inc.resolved_by = current_user.id
    inc.resolved_at = datetime.now(timezone.utc)
    inc.resolution_note = payload.resolution_note
    db.commit()
    db.refresh(inc)

    log_activity(
        db,
        category="incident",
        action="incident.resolve",
        message=f"Resolved incident #{inc.id}: {inc.title}",
        user_id=current_user.id,
        server_id=inc.server_id,
        ip_address=get_client_ip(request),
    )
    return IncidentOut.model_validate(inc)


@router.get("/alerts/channels", response_model=list[NotificationChannelOut])
def list_notification_channels(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[NotificationChannelOut]:
    items = db.query(NotificationChannel).order_by(NotificationChannel.id.asc()).all()
    return [NotificationChannelOut.model_validate(c) for c in items]


@router.post("/alerts/channels", response_model=NotificationChannelOut, status_code=status.HTTP_201_CREATED)
def create_notification_channel(
    payload: NotificationChannelCreate,
    request: Request,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> NotificationChannelOut:
    channel = NotificationChannel(**payload.model_dump())
    db.add(channel)
    db.commit()
    db.refresh(channel)

    log_activity(
        db,
        category="incident",
        action="alert_channel.create",
        message=f"Created notification channel '{channel.name}' ({channel.channel_type})",
        user_id=current_user.id,
        ip_address=get_client_ip(request),
    )
    return NotificationChannelOut.model_validate(channel)


@router.delete("/alerts/channels/{channel_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_notification_channel(
    channel_id: int,
    request: Request,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> None:
    channel = db.query(NotificationChannel).filter(NotificationChannel.id == channel_id).first()
    if channel is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Channel not found")
    name = channel.name
    db.delete(channel)
    db.commit()
    log_activity(
        db,
        category="incident",
        action="alert_channel.delete",
        message=f"Deleted notification channel '{name}'",
        user_id=current_user.id,
        ip_address=get_client_ip(request),
    )
