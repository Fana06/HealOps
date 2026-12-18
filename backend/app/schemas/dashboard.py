from datetime import datetime
from typing import Any

from pydantic import BaseModel


class ActivityLogOut(BaseModel):
    id: int
    user_id: int | None
    server_id: int | None
    category: str
    action: str
    message: str
    details: dict[str, Any]
    ip_address: str
    created_at: datetime

    model_config = {"from_attributes": True}


class DashboardSummaryOut(BaseModel):
    total_servers: int
    online_servers: int
    offline_servers: int
    degraded_servers: int
    unknown_servers: int
    open_incidents: int
    critical_incidents: int
    pending_approvals: int
    recoveries_24h: int
    avg_cpu_pct: float
    avg_memory_pct: float
    avg_disk_pct: float
    recent_activities: list[ActivityLogOut]
