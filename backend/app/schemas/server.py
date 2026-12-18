from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


EnvironmentType = Literal["production", "staging", "development", "testing"]
AuthType = Literal["password", "private_key"]
ServerStatus = Literal["online", "offline", "degraded", "unknown"]


class ServerCreate(BaseModel):
    name: str = Field(min_length=2, max_length=128)
    hostname: str = Field(min_length=1, max_length=255)
    ip_address: str = Field(min_length=1, max_length=64)
    ssh_port: int = Field(default=22, ge=1, le=65535)
    ssh_username: str = Field(default="root", min_length=1, max_length=64)
    auth_type: AuthType = "password"
    credential: str = Field(default="", max_length=16384)
    environment: EnvironmentType = "production"
    description: str = Field(default="", max_length=2000)
    tags: list[str] = Field(default_factory=list)
    managed_services: list[str] = Field(default_factory=list)
    protected_services: list[str] = Field(
        default_factory=lambda: ["sshd", "ssh", "postgresql", "systemd-journald"]
    )
    server_metadata: dict[str, Any] = Field(default_factory=dict)
    monitoring_enabled: bool = True
    monitoring_interval_sec: int = Field(default=30, ge=10, le=3600)
    cpu_threshold: float = Field(default=85.0, ge=1.0, le=100.0)
    memory_threshold: float = Field(default=85.0, ge=1.0, le=100.0)
    disk_threshold: float = Field(default=90.0, ge=1.0, le=100.0)


class ServerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=128)
    hostname: str | None = Field(default=None, min_length=1, max_length=255)
    ip_address: str | None = Field(default=None, min_length=1, max_length=64)
    ssh_port: int | None = Field(default=None, ge=1, le=65535)
    ssh_username: str | None = Field(default=None, min_length=1, max_length=64)
    auth_type: AuthType | None = None
    credential: str | None = Field(default=None, max_length=16384)
    environment: EnvironmentType | None = None
    description: str | None = Field(default=None, max_length=2000)
    tags: list[str] | None = None
    managed_services: list[str] | None = None
    protected_services: list[str] | None = None
    server_metadata: dict[str, Any] | None = None
    monitoring_enabled: bool | None = None
    monitoring_interval_sec: int | None = Field(default=None, ge=10, le=3600)
    cpu_threshold: float | None = Field(default=None, ge=1.0, le=100.0)
    memory_threshold: float | None = Field(default=None, ge=1.0, le=100.0)
    disk_threshold: float | None = Field(default=None, ge=1.0, le=100.0)


class ServerOut(BaseModel):
    id: int
    name: str
    hostname: str
    ip_address: str
    ssh_port: int
    ssh_username: str
    auth_type: str
    has_credential: bool = False
    environment: str
    status: str
    os_name: str
    os_version: str
    architecture: str
    cpu_cores: int | None
    memory_total_mb: int | None
    disk_total_gb: float | None
    description: str
    tags: list[str]
    managed_services: list[str]
    protected_services: list[str]
    server_metadata: dict[str, Any]
    monitoring_enabled: bool
    monitoring_interval_sec: int
    cpu_threshold: float
    memory_threshold: float
    disk_threshold: float
    last_seen_at: datetime | None
    last_error: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class SSHTestResult(BaseModel):
    server_id: int
    reachable: bool
    latency_ms: float | None = None
    os_info: dict[str, Any] = Field(default_factory=dict)
    message: str
