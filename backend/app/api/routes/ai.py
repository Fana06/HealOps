from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user
from app.db.database import get_db
from app.models.ai import AIAnalysis
from app.models.incident import Incident
from app.models.server import Server
from app.models.user import User
from app.schemas.ai import AIAnalysisOut, AIAskRequest, LogAnalysisRequest
from app.services.activity_service import log_activity
from app.services.ai_service import run_ai_analysis


router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.get("/analyses", response_model=list[AIAnalysisOut])
def list_analyses(
    limit: int = Query(default=30, ge=1, le=100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AIAnalysisOut]:
    items = db.query(AIAnalysis).order_by(AIAnalysis.created_at.desc()).limit(limit).all()
    return [AIAnalysisOut.model_validate(a) for a in items]


@router.post("/analyze-incident/{incident_id}", response_model=AIAnalysisOut)
async def analyze_incident(
    incident_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AIAnalysisOut:
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    server = db.query(Server).filter(Server.id == incident.server_id).first()

    analysis = await run_ai_analysis(
        db,
        analysis_type="incident_diagnosis",
        question=f"Diagnose incident #{incident.id}: {incident.title}",
        server=server,
        incident=incident,
        user_id=current_user.id,
    )
    log_activity(
        db,
        category="ai",
        action="ai.analyze_incident",
        message=f"Generated AI diagnosis for incident #{incident.id}",
        user_id=current_user.id,
        server_id=incident.server_id,
        ip_address=get_client_ip(request),
    )
    return AIAnalysisOut.model_validate(analysis)


@router.post("/analyze-logs", response_model=AIAnalysisOut)
async def analyze_logs(
    payload: LogAnalysisRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AIAnalysisOut:
    server = (
        db.query(Server).filter(Server.id == payload.server_id).first()
        if payload.server_id is not None
        else None
    )
    analysis = await run_ai_analysis(
        db,
        analysis_type="log_analysis",
        question=payload.question,
        server=server,
        logs=payload.logs,
        user_id=current_user.id,
    )
    log_activity(
        db,
        category="ai",
        action="ai.analyze_logs",
        message=f"Analyzed logs ({len(payload.logs)} chars)",
        user_id=current_user.id,
        server_id=payload.server_id,
        ip_address=get_client_ip(request),
    )
    return AIAnalysisOut.model_validate(analysis)


@router.post("/ask", response_model=AIAnalysisOut)
async def ask_ai(
    payload: AIAskRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AIAnalysisOut:
    server = (
        db.query(Server).filter(Server.id == payload.server_id).first()
        if payload.server_id is not None
        else None
    )
    incident = (
        db.query(Incident).filter(Incident.id == payload.incident_id).first()
        if payload.incident_id is not None
        else None
    )
    analysis = await run_ai_analysis(
        db,
        analysis_type="chat",
        question=payload.question,
        server=server,
        incident=incident,
        user_id=current_user.id,
    )
    log_activity(
        db,
        category="ai",
        action="ai.ask",
        message=f"AI query: {payload.question[:80]}",
        user_id=current_user.id,
        server_id=payload.server_id,
        ip_address=get_client_ip(request),
    )
    return AIAnalysisOut.model_validate(analysis)
