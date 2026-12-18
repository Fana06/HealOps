from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


SeverityLevel = Literal["critical", "high", "medium", "low"]
IncidentStatus = Literal["open", "acknowledged", "recovering", "resolved"]


class IncidentOut(BaseModel):
    id: int
    server_id: int
    fingerprint: str
    category: str
    severity: str
    status: str
    title: str
    description: str
    affected_service: str
    metric_value: float | None
    threshold_value: float | None
    occurrence_count: int
    first_seen_at: datetime
    last_seen_at: datetime
    acknowledged_by: int | None
    acknowledged_at: datetime | None
    resolved_by: int | None
    resolved_at: datetime | None
    resolution_note: str

    model_config = {"from_attributes": True}


class IncidentResolveRequest(BaseModel):
    resolution_note: str = Field(default="Resolved by operator", max_length=2000)


class NotificationChannelCreate(BaseModel):
    name: str = Field(min_length=2, max_length=128)
    channel_type: Literal["webhook", "log"] = "webhook"
    target_url: str = Field(default="", max_length=512)
    min_severity: SeverityLevel = "high"
    is_enabled: bool = True
    config: dict[str, Any] = Field(default_factory=dict)


class NotificationChannelOut(BaseModel):
    id: int
    name: str
    channel_type: str
    target_url: str
    min_severity: str
    is_enabled: bool
    config: dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}
