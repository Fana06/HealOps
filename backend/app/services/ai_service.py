import json
import logging
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.ai import AIAnalysis
from app.models.incident import Incident
from app.models.metric import ServerMetric
from app.models.server import Server


logger = logging.getLogger(__name__)


def _build_context_snapshot(
    db: Session,
    *,
    server: Server | None,
    incident: Incident | None,
    logs: str = "",
) -> dict[str, Any]:
    ctx: dict[str, Any] = {}
    if server:
        latest_metric = (
            db.query(ServerMetric)
            .filter(ServerMetric.server_id == server.id)
            .order_by(ServerMetric.collected_at.desc())
            .first()
        )
        ctx["server"] = {
            "id": server.id,
            "name": server.name,
            "environment": server.environment,
            "status": server.status,
            "os": f"{server.os_name} {server.os_version}".strip(),
            "managed_services": server.managed_services,
            "protected_services": server.protected_services,
            "last_error": server.last_error,
        }
        if latest_metric:
            ctx["latest_metric"] = {
                "cpu_usage_pct": latest_metric.cpu_usage_pct,
                "memory_usage_pct": latest_metric.memory_usage_pct,
                "disk_usage_pct": latest_metric.disk_usage_pct,
                "load_1m": latest_metric.load_1m,
                "services_status": latest_metric.services_status,
                "top_processes": latest_metric.top_processes[:5],
            }
    if incident:
        ctx["incident"] = {
            "id": incident.id,
            "category": incident.category,
            "severity": incident.severity,
            "status": incident.status,
            "title": incident.title,
            "description": incident.description,
            "affected_service": incident.affected_service,
            "metric_value": incident.metric_value,
            "threshold_value": incident.threshold_value,
            "occurrence_count": incident.occurrence_count,
        }
    if logs:
        ctx["logs_excerpt"] = logs[: settings.ai_max_log_chars]
    return ctx


def _heuristic_analysis(context: dict[str, Any], question: str) -> dict[str, Any]:
    """Deterministic fallback when no external AI API key is configured."""
    incident = context.get("incident") or {}
    metric = context.get("latest_metric") or {}
    server = context.get("server") or {}
    logs = context.get("logs_excerpt", "")

    category = incident.get("category", "")
    service = incident.get("affected_service", "")
    recommendations: list[dict[str, Any]] = []

    if category == "service" and service:
        diagnosis = f"Service '{service}' on {server.get('name', 'target')} is inactive or failed."
        root_cause = "The systemd unit stopped unexpectedly or failed health verification."
        is_protected = service in (server.get("protected_services") or [])
        recommendations.append(
            {
                "action_type": "fetch_logs",
                "target_service": service,
                "reason": "Inspect recent journald logs before restarting.",
                "requires_approval": False,
            }
        )
        if not is_protected:
            recommendations.append(
                {
                    "action_type": "restart_service",
                    "target_service": service,
                    "reason": f"Restart managed service '{service}' and verify active state.",
                    "requires_approval": True,
                }
            )
    elif category == "cpu" or (metric.get("cpu_usage_pct", 0) >= 85):
        diagnosis = f"Sustained high CPU utilization ({metric.get('cpu_usage_pct', 'N/A')}%)."
        root_cause = "One or more processes are consuming excessive CPU cycles."
        recommendations.append(
            {
                "action_type": "collect_diagnostics",
                "target_service": "",
                "reason": "Capture live process table and load average.",
                "requires_approval": False,
            }
        )
    elif category == "disk" or (metric.get("disk_usage_pct", 0) >= 90):
        diagnosis = f"Disk utilization is critically high ({metric.get('disk_usage_pct', 'N/A')}%)."
        root_cause = "Accumulated temporary files, logs, or application artifacts."
        recommendations.append(
            {
                "action_type": "clear_tmp",
                "target_service": "",
                "reason": "Remove stale files (>2 days) in /tmp to reclaim space.",
                "requires_approval": True,
            }
        )
    elif category == "connectivity":
        diagnosis = f"Server {server.get('name', 'target')} is unreachable over SSH."
        root_cause = server.get("last_error") or "Network interruption, host down, or sshd unavailable."
        recommendations.append(
            {
                "action_type": "collect_diagnostics",
                "target_service": "",
                "reason": "Verify network reachability and SSH daemon status from hypervisor/console.",
                "requires_approval": False,
            }
        )
    elif logs:
        has_oom = "out of memory" in logs.lower() or "oom-killer" in logs.lower()
        diagnosis = "OOM killer detected in logs." if has_oom else "Log excerpt analyzed via built-in heuristics."
        root_cause = (
            "Kernel terminated a process due to memory exhaustion."
            if has_oom
            else "Review error lines in log excerpt; configure AI_API_KEY for deep LLM synthesis."
        )
        recommendations.append(
            {
                "action_type": "collect_diagnostics",
                "target_service": "",
                "reason": "Gather current memory and process state.",
                "requires_approval": False,
            }
        )
    else:
        diagnosis = f"Infrastructure analysis for question: {question[:120]}"
        root_cause = (
            "Built-in heuristic mode active (AI_API_KEY is not configured). "
            f"Server status: {server.get('status', 'unknown')}."
        )
        recommendations.append(
            {
                "action_type": "collect_diagnostics",
                "target_service": "",
                "reason": "Collect fresh host diagnostics.",
                "requires_approval": False,
            }
        )

    return {
        "diagnosis": diagnosis,
        "root_cause": root_cause,
        "recommended_actions": recommendations,
        "confidence": "medium",
        "provider": "heuristic",
        "model": "healops-rules-v1",
    }


async def _call_llm(context: dict[str, Any], question: str) -> dict[str, Any] | None:
    if not settings.ai_api_key:
        return None

    system_prompt = (
        "You are HealOps Infrastructure Intelligence. Analyze the provided server telemetry, "
        "incident context, and logs. Respond ONLY in strict JSON with keys: "
        "diagnosis (string), root_cause (string), confidence (low|medium|high), "
        "recommended_actions (array of {action_type, target_service, reason, requires_approval}). "
        "Allowed action_type values: restart_service, reload_service, collect_diagnostics, fetch_logs, clear_tmp."
    )
    user_prompt = json.dumps({"question": question, "context": context}, default=str)

    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            if settings.ai_provider == "gemini":
                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{settings.ai_model}:generateContent?key={settings.ai_api_key}"
                )
                resp = await client.post(
                    url,
                    json={
                        "contents": [{"parts": [{"text": f"{system_prompt}\n\n{user_prompt}"}]}],
                        "generationConfig": {"responseMimeType": "application/json"},
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                text_out = data["candidates"][0]["content"]["parts"][0]["text"]
            else:
                base_url = settings.ai_base_url.rstrip("/") or "https://api.openai.com/v1"
                resp = await client.post(
                    f"{base_url}/chat/completions",
                    headers={"Authorization": f"Bearer {settings.ai_api_key}"},
                    json={
                        "model": settings.ai_model,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "response_format": {"type": "json_object"},
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                text_out = data["choices"][0]["message"]["content"]

            parsed = json.loads(text_out)
            return {
                "diagnosis": str(parsed.get("diagnosis", "")),
                "root_cause": str(parsed.get("root_cause", "")),
                "recommended_actions": list(parsed.get("recommended_actions", [])),
                "confidence": str(parsed.get("confidence", "medium")),
                "provider": settings.ai_provider,
                "model": settings.ai_model,
            }
    except Exception as exc:
        logger.warning("External AI API call failed, falling back to heuristics: %s", exc)
        return None


async def run_ai_analysis(
    db: Session,
    *,
    analysis_type: str,
    question: str,
    server: Server | None = None,
    incident: Incident | None = None,
    logs: str = "",
    user_id: int | None = None,
) -> AIAnalysis:
    context = _build_context_snapshot(db, server=server, incident=incident, logs=logs)
    llm_result = await _call_llm(context, question)
    result = llm_result or _heuristic_analysis(context, question)

    record = AIAnalysis(
        server_id=server.id if server else None,
        incident_id=incident.id if incident else None,
        analysis_type=analysis_type,
        prompt_summary=question[:500],
        context_snapshot=context,
        diagnosis=result["diagnosis"],
        root_cause=result["root_cause"],
        recommended_actions=result["recommended_actions"],
        confidence=result["confidence"],
        provider=result["provider"],
        model=result["model"],
        created_by=user_id,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record
