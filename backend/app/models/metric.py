from datetime import datetime, timezone
from typing import Any

from sqlalchemy import BigInteger, DateTime, Float, ForeignKey, Integer, JSON
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ServerMetric(Base):
    __tablename__ = "server_metrics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    server_id: Mapped[int] = mapped_column(
        ForeignKey("servers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    cpu_usage_pct: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    load_1m: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    load_5m: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    load_15m: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    memory_used_mb: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    memory_total_mb: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    memory_usage_pct: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    disk_used_gb: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    disk_total_gb: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    disk_usage_pct: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    uptime_seconds: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    network_rx_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    network_tx_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)

    network_interfaces: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    top_processes: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    services_status: Mapped[dict[str, str]] = mapped_column(JSON, nullable=False, default=dict)
    os_info: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)

    collected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)
