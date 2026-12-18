from datetime import datetime
from typing import Any

from pydantic import BaseModel


class ServerMetricOut(BaseModel):
    id: int
    server_id: int
    cpu_usage_pct: float
    load_1m: float
    load_5m: float
    load_15m: float
    memory_used_mb: int
    memory_total_mb: int
    memory_usage_pct: float
    disk_used_gb: float
    disk_total_gb: float
    disk_usage_pct: float
    uptime_seconds: int
    network_rx_bytes: int
    network_tx_bytes: int
    network_interfaces: list[dict[str, Any]]
    top_processes: list[dict[str, Any]]
    services_status: dict[str, str]
    os_info: dict[str, Any]
    collected_at: datetime

    model_config = {"from_attributes": True}


class ServerMonitoringOverview(BaseModel):
    server_id: int
    server_name: str
    hostname: str
    ip_address: str
    environment: str
    status: str
    last_seen_at: datetime | None
    latest_metric: ServerMetricOut | None = None
