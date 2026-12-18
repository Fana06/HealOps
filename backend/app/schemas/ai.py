from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class LogAnalysisRequest(BaseModel):
    server_id: int | None = None
    service_name: str = Field(default="", max_length=128)
    logs: str = Field(min_length=1, max_length=20000)
    question: str = Field(default="Identify root cause and safe recovery steps.", max_length=1000)


class AIAskRequest(BaseModel):
    server_id: int | None = None
    incident_id: int | None = None
    question: str = Field(min_length=2, max_length=2000)


class AIAnalysisOut(BaseModel):
    id: int
    server_id: int | None
    incident_id: int | None
    analysis_type: str
    prompt_summary: str
    diagnosis: str
    root_cause: str
    recommended_actions: list[dict[str, Any]]
    confidence: str
    provider: str
    model: str
    created_by: int | None
    created_at: datetime

    model_config = {"from_attributes": True}
