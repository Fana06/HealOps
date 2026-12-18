from datetime import datetime, timedelta, timezone
import logging
import re

from sqlalchemy.orm import Session

from app.infrastructure.ssh_manager import SSHConnectionError, ssh_manager
from app.models.incident import Incident
from app.models.recovery import RecoveryExecution, RecoveryPolicy
from app.models.server import Server
from app.services.activity_service import log_activity


logger = logging.getLogger(__name__)
SERVICE_NAME_RE = re.compile(r"^[a-zA-Z0-9._@-]+$")

ALLOWED_ACTIONS = {
    "restart_service",
    "reload_service",
    "collect_diagnostics",
    "fetch_logs",
    "clear_tmp",
}

HIGH_RISK_ACTIONS = {"restart_service", "clear_tmp"}


class RecoveryValidationError(Exception):
    pass


def validate_recovery_target(server: Server, action_type: str, target_service: str) -> None:
    if action_type not in ALLOWED_ACTIONS:
        raise RecoveryValidationError(f"Action '{action_type}' is not in the command allowlist")

    if action_type in {"restart_service", "reload_service", "fetch_logs"}:
        if not target_service or not SERVICE_NAME_RE.match(target_service):
            raise RecoveryValidationError("Invalid or missing target service name")

    if action_type in {"restart_service", "reload_service"}:
        if target_service in (server.protected_services or []):
            raise RecoveryValidationError(
                f"Service '{target_service}' is protected and cannot be restarted/reloaded automatically"
            )
        if target_service not in (server.managed_services or []):
            raise RecoveryValidationError(
                f"Service '{target_service}' is not in the server's managed_services allowlist"
            )


def _build_allowlisted_commands(action_type: str, target_service: str) -> tuple[str, str, str | None]:
    """Return (diagnostic_cmd, action_cmd, verify_cmd) using strict allowlisted templates."""
    if action_type == "restart_service":
        return (
            f"journalctl -u {target_service} -n 30 --no-pager 2>&1 || true",
            f"sudo -n systemctl restart {target_service} 2>&1 || systemctl restart {target_service} 2>&1",
            f"systemctl is-active {target_service}",
        )
    if action_type == "reload_service":
        return (
            f"systemctl status {target_service} --no-pager -n 15 2>&1 || true",
            f"sudo -n systemctl reload {target_service} 2>&1 || systemctl reload {target_service} 2>&1",
            f"systemctl is-active {target_service}",
        )
    if action_type == "fetch_logs":
        return (
            "",
            f"journalctl -u {target_service} -n 60 --no-pager 2>&1 || tail -n 60 /var/log/syslog 2>&1",
            None,
        )
    if action_type == "collect_diagnostics":
        return (
            "",
            "uptime; free -m; df -h /; ps -eo pid,comm,%cpu,%mem --sort=-%cpu | head -n 12",
            None,
        )
    if action_type == "clear_tmp":
        return (
            "df -h /tmp",
            "find /tmp -type f -mtime +2 -delete 2>&1 || true",
            "df -h /tmp",
        )
    raise RecoveryValidationError(f"Unsupported action '{action_type}'")


def create_recovery_execution(
    db: Session,
    *,
    server: Server,
    action_type: str,
    target_service: str = "",
    incident_id: int | None = None,
    policy: RecoveryPolicy | None = None,
    requested_by: int | None = None,
    require_approval_override: bool | None = None,
) -> RecoveryExecution:
    validate_recovery_target(server, action_type, target_service)

    if require_approval_override is not None:
        needs_approval = require_approval_override
    elif policy is not None:
        needs_approval = policy.requires_approval
    else:
        needs_approval = action_type in HIGH_RISK_ACTIONS

    max_attempts = (policy.max_retries + 1) if policy is not None else 1
    execution = RecoveryExecution(
        policy_id=policy.id if policy else None,
        incident_id=incident_id,
        server_id=server.id,
        action_type=action_type,
        target_service=target_service,
        command_key=action_type,
        status="pending_approval" if needs_approval else "approved",
        attempt_number=0,
        max_attempts=max_attempts,
        requested_by=requested_by,
    )
    db.add(execution)
    db.commit()
    db.refresh(execution)
    return execution


async def execute_recovery(db: Session, execution: RecoveryExecution, server: Server) -> RecoveryExecution:
    if execution.status not in {"approved", "pending_approval"}:
        return execution

    validate_recovery_target(server, execution.action_type, execution.target_service)
    diag_cmd, action_cmd, verify_cmd = _build_allowlisted_commands(
        execution.action_type, execution.target_service
    )

    execution.status = "running"
    execution.executed_at = datetime.now(timezone.utc)
    db.commit()

    # 1. Capture pre-action diagnostics if applicable
    if diag_cmd:
        try:
            diag_res = await ssh_manager.execute_command(
                host=server.ip_address,
                port=server.ssh_port,
                username=server.ssh_username,
                auth_type=server.auth_type,
                encrypted_credential=server.encrypted_credential,
                command=diag_cmd,
                retries=0,
            )
            execution.diagnostic_output = diag_res.stdout[:8000]
        except SSHConnectionError as exc:
            execution.diagnostic_output = f"Diagnostic capture failed: {exc}"

    # 2. Execute with retry + verification
    succeeded = False
    for attempt in range(1, execution.max_attempts + 1):
        execution.attempt_number = attempt
        db.commit()
        try:
            exec_res = await ssh_manager.execute_command(
                host=server.ip_address,
                port=server.ssh_port,
                username=server.ssh_username,
                auth_type=server.auth_type,
                encrypted_credential=server.encrypted_credential,
                command=action_cmd,
                retries=0,
            )
            execution.execution_output = (exec_res.stdout + "\n" + exec_res.stderr).strip()[:8000]
            if exec_res.exit_code != 0:
                execution.error_message = f"Action exited with code {exec_res.exit_code}"
                continue

            if verify_cmd:
                execution.status = "verifying"
                db.commit()
                verify_res = await ssh_manager.execute_command(
                    host=server.ip_address,
                    port=server.ssh_port,
                    username=server.ssh_username,
                    auth_type=server.auth_type,
                    encrypted_credential=server.encrypted_credential,
                    command=verify_cmd,
                    retries=0,
                )
                execution.verification_output = verify_res.stdout.strip()[:4000]
                if execution.action_type in {"restart_service", "reload_service"}:
                    if verify_res.exit_code == 0 and verify_res.stdout.strip() == "active":
                        succeeded = True
                        break
                    execution.error_message = (
                        f"Verification failed: service status is '{verify_res.stdout.strip()}'"
                    )
                elif verify_res.exit_code == 0:
                    succeeded = True
                    break
            else:
                succeeded = True
                break
        except SSHConnectionError as exc:
            execution.error_message = str(exc)[:2000]

    execution.status = "succeeded" if succeeded else "failed"
    execution.completed_at = datetime.now(timezone.utc)
    if succeeded:
        execution.error_message = ""
        if execution.incident_id:
            incident = db.query(Incident).filter(Incident.id == execution.incident_id).first()
            if incident and incident.status != "resolved":
                incident.status = "resolved"
                incident.resolved_at = datetime.now(timezone.utc)
                incident.resolution_note = (
                    f"Resolved by recovery execution #{execution.id} ({execution.action_type})"
                )

    db.commit()
    db.refresh(execution)

    log_activity(
        db,
        category="recovery",
        action=f"recovery.{execution.status}",
        message=f"Recovery {execution.action_type} on {server.name} ({execution.target_service or 'host'}) -> {execution.status}",
        user_id=execution.approved_by or execution.requested_by,
        server_id=server.id,
        details={"execution_id": execution.id, "attempt": execution.attempt_number},
    )
    return execution


async def evaluate_recovery_policies(db: Session, server: Server, incidents: list[Incident]) -> None:
    if not incidents:
        return

    policies = (
        db.query(RecoveryPolicy)
        .filter(
            RecoveryPolicy.is_enabled.is_(True),
            (RecoveryPolicy.server_id == server.id) | (RecoveryPolicy.server_id.is_(None)),
        )
        .all()
    )
    if not policies:
        return

    now = datetime.now(timezone.utc)
    for incident in incidents:
        for policy in policies:
            if policy.trigger_category != incident.category:
                continue
            target_svc = policy.target_service or incident.affected_service
            if policy.target_service and incident.affected_service and policy.target_service != incident.affected_service:
                continue

            # Cooldown check
            cutoff = now - timedelta(seconds=policy.cooldown_seconds)
            recent = (
                db.query(RecoveryExecution)
                .filter(
                    RecoveryExecution.policy_id == policy.id,
                    RecoveryExecution.server_id == server.id,
                    RecoveryExecution.created_at >= cutoff,
                )
                .first()
            )
            if recent:
                continue

            try:
                execution = create_recovery_execution(
                    db,
                    server=server,
                    action_type=policy.action_type,
                    target_service=target_svc,
                    incident_id=incident.id,
                    policy=policy,
                )
            except RecoveryValidationError as exc:
                logger.info("Policy '%s' skipped for %s: %s", policy.name, server.name, exc)
                continue

            if not policy.requires_approval:
                await execute_recovery(db, execution, server)
