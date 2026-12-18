from typing import Any

from sqlalchemy.orm import Session

from app.models.activity import ActivityLog


def log_activity(
    db: Session,
    *,
    category: str,
    action: str,
    message: str,
    user_id: int | None = None,
    server_id: int | None = None,
    details: dict[str, Any] | None = None,
    ip_address: str = "",
) -> ActivityLog:
    entry = ActivityLog(
        user_id=user_id,
        server_id=server_id,
        category=category,
        action=action,
        message=message[:512],
        details=details or {},
        ip_address=ip_address,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry
