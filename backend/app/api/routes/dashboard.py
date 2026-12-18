from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.database import get_db
from app.models.activity import ActivityLog
from app.models.incident import Incident
from app.models.metric import ServerMetric
from app.models.recovery import RecoveryExecution
from app.models.server import Server
from app.models.user import User
from app.schemas.dashboard import ActivityLogOut, DashboardSummaryOut


router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/dashboard/summary", response_model=DashboardSummaryOut)
def get_dashboard_summary(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardSummaryOut:
    servers = db.query(Server).all()
    total = len(servers)
    online = sum(1 for s in servers if s.status == "online")
    offline = sum(1 for s in servers if s.status == "offline")
    degraded = sum(1 for s in servers if s.status == "degraded")
    unknown = sum(1 for s in servers if s.status == "unknown")

    open_incidents = (
        db.query(Incident)
        .filter(Incident.status.in_(["open", "acknowledged", "recovering"]))
        .count()
    )
    critical_incidents = (
        db.query(Incident)
        .filter(
            Incident.status.in_(["open", "acknowledged", "recovering"]),
            Incident.severity == "critical",
        )
        .count()
    )
    pending_approvals = (
        db.query(RecoveryExecution)
        .filter(RecoveryExecution.status == "pending_approval")
        .count()
    )
    cutoff_24h = datetime.now(timezone.utc) - timedelta(hours=24)
    recoveries_24h = (
        db.query(RecoveryExecution)
        .filter(RecoveryExecution.created_at >= cutoff_24h)
        .count()
    )

    # Latest metric per server for fleet averages
    subq = (
        db.query(
            ServerMetric.server_id,
            func.max(ServerMetric.collected_at).label("max_ts"),
        )
        .group_by(ServerMetric.server_id)
        .subquery()
    )
    latest_metrics = (
        db.query(ServerMetric)
        .join(
            subq,
            (ServerMetric.server_id == subq.c.server_id)
            & (ServerMetric.collected_at == subq.c.max_ts),
        )
        .all()
    )

    if latest_metrics:
        avg_cpu = round(sum(m.cpu_usage_pct for m in latest_metrics) / len(latest_metrics), 2)
        avg_mem = round(sum(m.memory_usage_pct for m in latest_metrics) / len(latest_metrics), 2)
        avg_disk = round(sum(m.disk_usage_pct for m in latest_metrics) / len(latest_metrics), 2)
    else:
        avg_cpu = avg_mem = avg_disk = 0.0

    recent_activities = (
        db.query(ActivityLog)
        .order_by(ActivityLog.created_at.desc())
        .limit(15)
        .all()
    )

    return DashboardSummaryOut(
        total_servers=total,
        online_servers=online,
        offline_servers=offline,
        degraded_servers=degraded,
        unknown_servers=unknown,
        open_incidents=open_incidents,
        critical_incidents=critical_incidents,
        pending_approvals=pending_approvals,
        recoveries_24h=recoveries_24h,
        avg_cpu_pct=avg_cpu,
        avg_memory_pct=avg_mem,
        avg_disk_pct=avg_disk,
        recent_activities=[ActivityLogOut.model_validate(a) for a in recent_activities],
    )


@router.get("/activities", response_model=list[ActivityLogOut])
def list_activities(
    category: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ActivityLogOut]:
    query = db.query(ActivityLog)
    if category:
        query = query.filter(ActivityLog.category == category)
    items = query.order_by(ActivityLog.created_at.desc()).limit(limit).all()
    return [ActivityLogOut.model_validate(a) for a in items]
