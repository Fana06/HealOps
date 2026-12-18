from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Server(Base):
    __tablename__ = "servers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    hostname: Mapped[str] = mapped_column(String(255), nullable=False)
    ip_address: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    ssh_port: Mapped[int] = mapped_column(Integer, nullable=False, default=22)
    ssh_username: Mapped[str] = mapped_column(String(64), nullable=False, default="root")
    auth_type: Mapped[str] = mapped_column(String(32), nullable=False, default="password")  # password | private_key
    encrypted_credential: Mapped[str] = mapped_column(Text, nullable=False, default="")

    environment: Mapped[str] = mapped_column(String(32), nullable=False, default="production", index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="unknown", index=True)

    os_name: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    os_version: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    architecture: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    cpu_cores: Mapped[int | None] = mapped_column(Integer, nullable=True)
    memory_total_mb: Mapped[int | None] = mapped_column(Integer, nullable=True)
    disk_total_gb: Mapped[float | None] = mapped_column(Float, nullable=True)

    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    tags: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    managed_services: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    protected_services: Mapped[list[str]] = mapped_column(
        JSON,
        nullable=False,
        default=lambda: ["sshd", "ssh", "postgresql", "systemd-journald"],
    )
    server_metadata: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)

    monitoring_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    monitoring_interval_sec: Mapped[int] = mapped_column(Integer, nullable=False, default=30)
    cpu_threshold: Mapped[float] = mapped_column(Float, nullable=False, default=85.0)
    memory_threshold: Mapped[float] = mapped_column(Float, nullable=False, default=85.0)
    disk_threshold: Mapped[float] = mapped_column(Float, nullable=False, default=90.0)

    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[str] = mapped_column(Text, nullable=False, default="")

    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
