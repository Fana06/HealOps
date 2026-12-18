from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.database import get_db
from app.models.metric import ServerMetric
from app.models.server import Server
from app.models.user import User
from app.schemas.monitoring import ServerMetricOut, ServerMonitoringOverview


router = APIRouter(prefix="/api", tags=["monitoring"])

RANGE_MAP = {
    "1h": timedelta(hours=1),
    "6h": timedelta(hours=6),
    "24h": timedelta(hours=24),
    "7d": timedelta(days=7),
}


@router.get("/monitoring/overview", response_model=list[ServerMonitoringOverview])
def monitoring_overview(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ServerMonitoringOverview]:
    servers = db.query(Server).order_by(Server.id.asc()).all()
    subq = (
        db.query(
            ServerMetric.server_id,
            func.max(ServerMetric.collected_at).label("max_ts"),
        )
        .group_by(ServerMetric.server_id)
        .subquery()
    )
    latest_rows = (
        db.query(ServerMetric)
        .join(
            subq,
            (ServerMetric.server_id == subq.c.server_id)
            & (ServerMetric.collected_at == subq.c.max_ts),
        )
        .all()
    )
    latest_by_server = {m.server_id: m for m in latest_rows}

    result: list[ServerMonitoringOverview] = []
    for srv in servers:
        m = latest_by_server.get(srv.id)
        result.append(
            ServerMonitoringOverview(
                server_id=srv.id,
                server_name=srv.name,
                hostname=srv.hostname,
                ip_address=srv.ip_address,
                environment=srv.environment,
                status=srv.status,
                last_seen_at=srv.last_seen_at,
                latest_metric=ServerMetricOut.model_validate(m) if m else None,
            )
        )
    return result


@router.get("/servers/{server_id}/metrics", response_model=list[ServerMetricOut])
def get_server_metrics(
    server_id: int,
    range_key: str = Query(default="1h", alias="range"),
    limit: int = Query(default=200, ge=1, le=1000),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ServerMetricOut]:
    server = db.query(Server).filter(Server.id == server_id).first()
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")

    delta = RANGE_MAP.get(range_key, timedelta(hours=1))
    cutoff = datetime.now(timezone.utc) - delta
    metrics = (
        db.query(ServerMetric)
        .filter(ServerMetric.server_id == server_id, ServerMetric.collected_at >= cutoff)
        .order_by(ServerMetric.collected_at.asc())
        .limit(limit)
        .all()
    )
    return [ServerMetricOut.model_validate(m) for m in metrics]
