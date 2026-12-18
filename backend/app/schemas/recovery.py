from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


ActionType = Literal[
    "restart_service",
    "reload_service",
    "collect_diagnostics",
    "fetch_logs",
    "clear_tmp",
]


class RecoveryPolicyCreate(BaseModel):
    name: str = Field(min_length=2, max_length=128)
    description: str = Field(default="", max_length=1000)
    server_id: int | None = None
    trigger_category: Literal["service", "cpu", "memory", "disk", "connectivity"]
    action_type: ActionType
    target_service: str = Field(default="", max_length=128)
    requires_approval: bool = True
    max_retries: int = Field(default=2, ge=0, le=5)
    cooldown_seconds: int = Field(default=300, ge=30, le=86400)
    is_enabled: bool = True
    conditions: dict[str, Any] = Field(default_factory=dict)


class RecoveryPolicyUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=128)
    description: str | None = Field(default=None, max_length=1000)
    requires_approval: bool | None = None
    max_retries: int | None = Field(default=None, ge=0, le=5)
    cooldown_seconds: int | None = Field(default=None, ge=30, le=86400)
    is_enabled: bool | None = None
    conditions: dict[str, Any] | None = None


class RecoveryPolicyOut(BaseModel):
    id: int
    name: str
    description: str
    server_id: int | None
    trigger_category: str
    action_type: str
    target_service: str
    requires_approval: bool
    max_retries: int
    cooldown_seconds: int
    is_enabled: bool
    conditions: dict[str, Any]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class RecoveryTriggerRequest(BaseModel):
    server_id: int
    incident_id: int | None = None
    action_type: ActionType
    target_service: str = Field(default="", max_length=128)
    require_approval: bool | None = None


class RecoveryExecutionOut(BaseModel):
    id: int
    policy_id: int | None
    incident_id: int | None
    server_id: int
    action_type: str
    target_service: str
    command_key: str
    status: str
    attempt_number: int
    max_attempts: int
    diagnostic_output: str
    execution_output: str
    verification_output: str
    error_message: str
    requested_by: int | None
    approved_by: int | None
    approved_at: datetime | None
    executed_at: datetime | None
    completed_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}
