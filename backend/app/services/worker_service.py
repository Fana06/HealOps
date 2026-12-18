import asyncio
import logging
from typing import Any

from fastapi import WebSocket

from app.core.config import settings
from app.db.database import SessionLocal
from app.models.server import Server
from app.services.incident_service import evaluate_connectivity_failure, evaluate_metric_incidents
from app.services.monitoring_service import collect_server_metrics
from app.services.recovery_service import evaluate_recovery_policies


logger = logging.getLogger(__name__)


class LiveConnectionManager:
    def __init__(self) -> None:
        self._connections: set[WebSocket] = set()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.add(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        self._connections.discard(websocket)

    async def broadcast(self, event: str, payload: dict[str, Any]) -> None:
        if not self._connections:
            return
        message = {"event": event, "data": payload}
        stale: list[WebSocket] = []
        for ws in list(self._connections):
            try:
                await ws.send_json(message)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self._connections.discard(ws)


live_manager = LiveConnectionManager()


async def poll_single_server(server_id: int) -> None:
    db = SessionLocal()
    try:
        server = db.query(Server).filter(Server.id == server_id).first()
        if server is None or not server.monitoring_enabled:
            return

        metric = await collect_server_metrics(db, server)
        if metric is None:
            new_incidents = await evaluate_connectivity_failure(db, server, server.last_error)
        else:
            new_incidents = await evaluate_metric_incidents(db, server, metric)
            await live_manager.broadcast(
                "metric_update",
                {
                    "server_id": server.id,
                    "status": server.status,
                    "cpu_usage_pct": metric.cpu_usage_pct,
                    "memory_usage_pct": metric.memory_usage_pct,
                    "disk_usage_pct": metric.disk_usage_pct,
                },
            )

        if new_incidents:
            await evaluate_recovery_policies(db, server, new_incidents)
            for inc in new_incidents:
                await live_manager.broadcast(
                    "incident_created",
                    {
                        "id": inc.id,
                        "server_id": server.id,
                        "title": inc.title,
                        "severity": inc.severity,
                    },
                )
    except Exception:
        logger.exception("Unhandled error polling server_id=%s", server_id)
    finally:
        db.close()


async def monitoring_loop(stop_event: asyncio.Event) -> None:
    logger.info(
        "Background monitoring loop started (interval=%ss)",
        settings.monitoring_poll_interval_seconds,
    )
    while not stop_event.is_set():
        db = SessionLocal()
        try:
            server_ids = [
                row[0]
                for row in db.query(Server.id).filter(Server.monitoring_enabled.is_(True)).all()
            ]
        except Exception:
            logger.exception("Failed to query servers for monitoring loop")
            server_ids = []
        finally:
            db.close()

        if server_ids:
            await asyncio.gather(*(poll_single_server(sid) for sid in server_ids))

        try:
            await asyncio.wait_for(
                stop_event.wait(),
                timeout=settings.monitoring_poll_interval_seconds,
            )
        except TimeoutError:
            continue
    logger.info("Background monitoring loop stopped")
