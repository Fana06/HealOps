from datetime import datetime, timezone
import logging
import re
from typing import Any

from sqlalchemy.orm import Session

from app.infrastructure.ssh_manager import SSHConnectionError, ssh_manager
from app.models.metric import ServerMetric
from app.models.server import Server


logger = logging.getLogger(__name__)
SERVICE_NAME_RE = re.compile(r"^[a-zA-Z0-9._@-]+$")


def _sanitize_service_names(services: list[str]) -> list[str]:
    return [s for s in services if isinstance(s, str) and SERVICE_NAME_RE.match(s)]


def build_telemetry_command(services: list[str]) -> str:
    safe_services = _sanitize_service_names(services)
    svc_cmd = " ".join(
        f"echo \"{svc}:$(systemctl is-active {svc} 2>/dev/null || echo unknown)\""
        for svc in safe_services
    )
    if not svc_cmd:
        svc_cmd = "true"

    return (
        "echo '===OS==='; "
        "cat /etc/os-release 2>/dev/null | grep -E '^(NAME|VERSION_ID)='; "
        "uname -m; nproc; "
        "echo '===LOAD==='; cat /proc/loadavg; "
        "echo '===CPU==='; "
        "awk '/^cpu /{u=$2+$4; t=$2+$3+$4+$5+$6+$7+$8; if(t>0) printf \"%.2f\\n\", (u*100)/t; else print \"0\"}' /proc/stat; "
        "echo '===MEM==='; free -m | awk 'NR==2{print $2, $3}'; "
        "echo '===DISK==='; df -BG --output=size,used,pcent / | tail -n 1; "
        "echo '===UPTIME==='; cut -d' ' -f1 /proc/uptime; "
        "echo '===NET==='; cat /proc/net/dev | tail -n +3; "
        "echo '===PROC==='; ps -eo pid,comm,%cpu,%mem --sort=-%cpu | head -n 9; "
        f"echo '===SVC==='; {svc_cmd}"
    )


def parse_telemetry_output(stdout: str) -> dict[str, Any]:
    sections: dict[str, list[str]] = {}
    current = ""
    for line in stdout.splitlines():
        stripped = line.strip()
        if stripped.startswith("===") and stripped.endswith("==="):
            current = stripped.strip("=")
            sections[current] = []
        elif current:
            sections.setdefault(current, []).append(line)

    # OS info
    os_name = ""
    os_version = ""
    arch = ""
    cpu_cores: int | None = None
    for line in sections.get("OS", []):
        s = line.strip()
        if s.startswith("NAME="):
            os_name = s.split("=", 1)[1].strip().strip('"')
        elif s.startswith("VERSION_ID="):
            os_version = s.split("=", 1)[1].strip().strip('"')
        elif s in {"x86_64", "aarch64", "arm64", "armv7l", "i686"}:
            arch = s
        elif s.isdigit():
            cpu_cores = int(s)

    # Load
    load_1m = load_5m = load_15m = 0.0
    load_lines = sections.get("LOAD", [])
    if load_lines:
        parts = load_lines[0].split()
        if len(parts) >= 3:
            load_1m = float(parts[0])
            load_5m = float(parts[1])
            load_15m = float(parts[2])

    # CPU
    cpu_usage_pct = 0.0
    cpu_lines = sections.get("CPU", [])
    if cpu_lines:
        try:
            cpu_usage_pct = round(min(100.0, max(0.0, float(cpu_lines[0].strip()))), 2)
        except ValueError:
            cpu_usage_pct = 0.0

    # Memory
    mem_total_mb = mem_used_mb = 0
    mem_usage_pct = 0.0
    mem_lines = sections.get("MEM", [])
    if mem_lines:
        parts = mem_lines[0].split()
        if len(parts) >= 2:
            mem_total_mb = int(parts[0])
            mem_used_mb = int(parts[1])
            if mem_total_mb > 0:
                mem_usage_pct = round((mem_used_mb / mem_total_mb) * 100.0, 2)

    # Disk
    disk_total_gb = disk_used_gb = disk_usage_pct = 0.0
    disk_lines = sections.get("DISK", [])
    if disk_lines:
        parts = disk_lines[0].split()
        if len(parts) >= 3:
            disk_total_gb = float(parts[0].rstrip("G"))
            disk_used_gb = float(parts[1].rstrip("G"))
            disk_usage_pct = float(parts[2].rstrip("%"))

    # Uptime
    uptime_seconds = 0
    uptime_lines = sections.get("UPTIME", [])
    if uptime_lines:
        try:
            uptime_seconds = int(float(uptime_lines[0].strip()))
        except ValueError:
            uptime_seconds = 0

    # Network
    rx_total = tx_total = 0
    interfaces: list[dict[str, Any]] = []
    for line in sections.get("NET", []):
        if ":" not in line:
            continue
        iface, stats = line.split(":", 1)
        iface = iface.strip()
        if iface == "lo":
            continue
        cols = stats.split()
        if len(cols) >= 9:
            rx = int(cols[0])
            tx = int(cols[8])
            rx_total += rx
            tx_total += tx
            interfaces.append({"interface": iface, "rx_bytes": rx, "tx_bytes": tx})

    # Processes
    top_processes: list[dict[str, Any]] = []
    proc_lines = sections.get("PROC", [])
    for line in proc_lines[1:]:
        parts = line.split(None, 3)
        if len(parts) == 4:
            try:
                top_processes.append(
                    {
                        "pid": int(parts[0]),
                        "command": parts[1],
                        "cpu_pct": float(parts[2]),
                        "mem_pct": float(parts[3]),
                    }
                )
            except ValueError:
                continue

    # Services
    services_status: dict[str, str] = {}
    for line in sections.get("SVC", []):
        if ":" in line:
            svc, st = line.split(":", 1)
            services_status[svc.strip()] = st.strip()

    return {
        "os_info": {
            "os_name": os_name,
            "os_version": os_version,
            "architecture": arch,
            "cpu_cores": cpu_cores,
        },
        "cpu_usage_pct": cpu_usage_pct,
        "load_1m": load_1m,
        "load_5m": load_5m,
        "load_15m": load_15m,
        "memory_used_mb": mem_used_mb,
        "memory_total_mb": mem_total_mb,
        "memory_usage_pct": mem_usage_pct,
        "disk_used_gb": disk_used_gb,
        "disk_total_gb": disk_total_gb,
        "disk_usage_pct": disk_usage_pct,
        "uptime_seconds": uptime_seconds,
        "network_rx_bytes": rx_total,
        "network_tx_bytes": tx_total,
        "network_interfaces": interfaces,
        "top_processes": top_processes,
        "services_status": services_status,
    }


async def test_server_ssh(server: Server) -> dict[str, Any]:
    try:
        res = await ssh_manager.execute_command(
            host=server.ip_address,
            port=server.ssh_port,
            username=server.ssh_username,
            auth_type=server.auth_type,
            encrypted_credential=server.encrypted_credential,
            command="uname -srm; cat /etc/os-release 2>/dev/null | grep -E '^(NAME|VERSION_ID)='",
            retries=1,
        )
        return {
            "server_id": server.id,
            "reachable": res.exit_code == 0,
            "latency_ms": res.duration_ms,
            "os_info": {"raw": res.stdout.strip()},
            "message": "SSH connection succeeded" if res.exit_code == 0 else res.stderr.strip(),
        }
    except SSHConnectionError as exc:
        return {
            "server_id": server.id,
            "reachable": False,
            "latency_ms": None,
            "os_info": {},
            "message": str(exc),
        }


async def collect_server_metrics(db: Session, server: Server) -> ServerMetric | None:
    services = list(dict.fromkeys([*server.managed_services, *server.protected_services]))
    command = build_telemetry_command(services)
    now = datetime.now(timezone.utc)

    try:
        result = await ssh_manager.execute_command(
            host=server.ip_address,
            port=server.ssh_port,
            username=server.ssh_username,
            auth_type=server.auth_type,
            encrypted_credential=server.encrypted_credential,
            command=command,
        )
        if result.exit_code != 0 and not result.stdout.strip():
            raise SSHConnectionError(result.stderr.strip() or "Empty telemetry response")

        parsed = parse_telemetry_output(result.stdout)
        os_info = parsed["os_info"]

        metric = ServerMetric(
            server_id=server.id,
            cpu_usage_pct=parsed["cpu_usage_pct"],
            load_1m=parsed["load_1m"],
            load_5m=parsed["load_5m"],
            load_15m=parsed["load_15m"],
            memory_used_mb=parsed["memory_used_mb"],
            memory_total_mb=parsed["memory_total_mb"],
            memory_usage_pct=parsed["memory_usage_pct"],
            disk_used_gb=parsed["disk_used_gb"],
            disk_total_gb=parsed["disk_total_gb"],
            disk_usage_pct=parsed["disk_usage_pct"],
            uptime_seconds=parsed["uptime_seconds"],
            network_rx_bytes=parsed["network_rx_bytes"],
            network_tx_bytes=parsed["network_tx_bytes"],
            network_interfaces=parsed["network_interfaces"],
            top_processes=parsed["top_processes"],
            services_status=parsed["services_status"],
            os_info=os_info,
            collected_at=now,
        )
        db.add(metric)

        # Determine degraded if any threshold breached or managed service inactive
        degraded = (
            parsed["cpu_usage_pct"] >= server.cpu_threshold
            or parsed["memory_usage_pct"] >= server.memory_threshold
            or parsed["disk_usage_pct"] >= server.disk_threshold
            or any(
                parsed["services_status"].get(svc) not in {"active", "unknown", None}
                for svc in server.managed_services
            )
        )

        server.status = "degraded" if degraded else "online"
        server.last_seen_at = now
        server.last_error = ""
        if os_info.get("os_name"):
            server.os_name = os_info["os_name"]
        if os_info.get("os_version"):
            server.os_version = os_info["os_version"]
        if os_info.get("architecture"):
            server.architecture = os_info["architecture"]
        if os_info.get("cpu_cores"):
            server.cpu_cores = os_info["cpu_cores"]
        if parsed["memory_total_mb"]:
            server.memory_total_mb = parsed["memory_total_mb"]
        if parsed["disk_total_gb"]:
            server.disk_total_gb = parsed["disk_total_gb"]

        db.commit()
        db.refresh(metric)
        return metric
    except SSHConnectionError as exc:
        server.status = "offline"
        server.last_error = str(exc)[:1000]
        db.commit()
        logger.warning("Monitoring failed for server %s (%s): %s", server.name, server.ip_address, exc)
        return None
