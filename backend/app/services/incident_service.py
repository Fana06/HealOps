from datetime import datetime, timezone
import logging

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.incident import Incident, NotificationChannel
from app.models.metric import ServerMetric
from app.models.server import Server


logger = logging.getLogger(__name__)

SEVERITY_RANK = {"low": 1, "medium": 2, "high": 3, "critical": 4}


async def _dispatch_notifications(db: Session, incident: Incident, server: Server) -> None:
    channels = db.query(NotificationChannel).filter(NotificationChannel.is_enabled.is_(True)).all()
    inc_rank = SEVERITY_RANK.get(incident.severity, 2)

    payload = {
        "incident_id": incident.id,
        "server_id": server.id,
        "server_name": server.name,
        "category": incident.category,
        "severity": incident.severity,
        "title": incident.title,
        "description": incident.description,
        "status": incident.status,
    }

    for channel in channels:
        min_rank = SEVERITY_RANK.get(channel.min_severity, 3)
        if inc_rank < min_rank:
            continue
        if channel.channel_type == "log":
            logger.warning("ALERT [%s] %s: %s", incident.severity.upper(), server.name, incident.title)
        elif channel.channel_type == "webhook" and channel.target_url:
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    await client.post(channel.target_url, json=payload)
            except Exception as exc:
                logger.warning("Failed to send webhook notification to %s: %s", channel.name, exc)

    if settings.alert_webhook_url and inc_rank >= SEVERITY_RANK["high"]:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                await client.post(settings.alert_webhook_url, json=payload)
        except Exception as exc:
            logger.warning("Failed to send global alert webhook: %s", exc)


async def _upsert_incident(
    db: Session,
    *,
    server: Server,
    category: str,
    severity: str,
    title: str,
    description: str,
    affected_service: str = "",
    metric_value: float | None = None,
    threshold_value: float | None = None,
) -> tuple[Incident, bool]:
    fingerprint = f"{server.id}:{category}:{affected_service or 'host'}"
    now = datetime.now(timezone.utc)

    existing = (
        db.query(Incident)
        .filter(
            Incident.fingerprint == fingerprint,
            Incident.status.in_(["open", "acknowledged", "recovering"]),
        )
        .first()
    )
    if existing:
        existing.occurrence_count += 1
        existing.last_seen_at = now
        existing.metric_value = metric_value
        existing.severity = severity
        db.commit()
        db.refresh(existing)
        return existing, False

    incident = Incident(
        server_id=server.id,
        fingerprint=fingerprint,
        category=category,
        severity=severity,
        status="open",
        title=title,
        description=description,
        affected_service=affected_service,
        metric_value=metric_value,
        threshold_value=threshold_value,
        occurrence_count=1,
        first_seen_at=now,
        last_seen_at=now,
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)
    await _dispatch_notifications(db, incident, server)
    return incident, True


def _auto_resolve_by_fingerprint(
    db: Session,
    *,
    server_id: int,
    category: str,
    affected_service: str = "",
    note: str = "Automatically resolved after condition normalized",
) -> None:
    fingerprint = f"{server_id}:{category}:{affected_service or 'host'}"
    now = datetime.now(timezone.utc)
    open_incidents = (
        db.query(Incident)
        .filter(
            Incident.fingerprint == fingerprint,
            Incident.status.in_(["open", "acknowledged", "recovering"]),
        )
        .all()
    )
    for inc in open_incidents:
        inc.status = "resolved"
        inc.resolved_at = now
        inc.resolution_note = note
    if open_incidents:
        db.commit()


async def evaluate_connectivity_failure(db: Session, server: Server, error_message: str) -> list[Incident]:
    inc, is_new = await _upsert_incident(
        db,
        server=server,
        category="connectivity",
        severity="critical",
        title=f"Server {server.name} unreachable via SSH",
        description=error_message or "SSH connection failed during monitoring poll.",
    )
    return [inc] if is_new else []


async def evaluate_metric_incidents(
    db: Session,
    server: Server,
    metric: ServerMetric,
) -> list[Incident]:
    newly_created: list[Incident] = []

    # Connectivity restored -> resolve any open connectivity incident
    _auto_resolve_by_fingerprint(
        db,
        server_id=server.id,
        category="connectivity",
        note="SSH connectivity restored",
    )

    # CPU check
    if metric.cpu_usage_pct >= server.cpu_threshold:
        sev = "critical" if metric.cpu_usage_pct >= 95.0 else "high"
        inc, is_new = await _upsert_incident(
            db,
            server=server,
            category="cpu",
            severity=sev,
            title=f"High CPU usage on {server.name} ({metric.cpu_usage_pct:.1f}%)",
            description=f"CPU usage {metric.cpu_usage_pct:.1f}% exceeded threshold {server.cpu_threshold:.1f}%.",
            metric_value=metric.cpu_usage_pct,
            threshold_value=server.cpu_threshold,
        )
        if is_new:
            newly_created.append(inc)
    else:
        _auto_resolve_by_fingerprint(db, server_id=server.id, category="cpu")

    # Memory check
    if metric.memory_usage_pct >= server.memory_threshold:
        sev = "critical" if metric.memory_usage_pct >= 95.0 else "high"
        inc, is_new = await _upsert_incident(
            db,
            server=server,
            category="memory",
            severity=sev,
            title=f"High memory usage on {server.name} ({metric.memory_usage_pct:.1f}%)",
            description=f"Memory usage {metric.memory_usage_pct:.1f}% exceeded threshold {server.memory_threshold:.1f}%.",
            metric_value=metric.memory_usage_pct,
            threshold_value=server.memory_threshold,
        )
        if is_new:
            newly_created.append(inc)
    else:
        _auto_resolve_by_fingerprint(db, server_id=server.id, category="memory")

    # Disk check
    if metric.disk_usage_pct >= server.disk_threshold:
        sev = "critical" if metric.disk_usage_pct >= 95.0 else "high"
        inc, is_new = await _upsert_incident(
            db,
            server=server,
            category="disk",
            severity=sev,
            title=f"High disk usage on {server.name} ({metric.disk_usage_pct:.1f}%)",
            description=f"Disk usage {metric.disk_usage_pct:.1f}% exceeded threshold {server.disk_threshold:.1f}%.",
            metric_value=metric.disk_usage_pct,
            threshold_value=server.disk_threshold,
        )
        if is_new:
            newly_created.append(inc)
    else:
        _auto_resolve_by_fingerprint(db, server_id=server.id, category="disk")

    # Service checks
    for svc, status in metric.services_status.items():
        if status in {"inactive", "failed", "dead"}:
            sev = "critical" if svc in server.protected_services else "high"
            inc, is_new = await _upsert_incident(
                db,
                server=server,
                category="service",
                severity=sev,
                title=f"Service '{svc}' is {status} on {server.name}",
                description=f"Systemd reported service '{svc}' status as '{status}'.",
                affected_service=svc,
            )
            if is_new:
                newly_created.append(inc)
        elif status == "active":
            _auto_resolve_by_fingerprint(
                db,
                server_id=server.id,
                category="service",
                affected_service=svc,
                note=f"Service '{svc}' is active again",
            )

    return newly_created
