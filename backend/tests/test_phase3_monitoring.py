from fastapi.testclient import TestClient

from app.infrastructure.ssh_manager import SSHCommandResult, ssh_manager
from app.services.monitoring_service import parse_telemetry_output


SAMPLE_TELEMETRY = """===OS===
NAME="Debian GNU/Linux"
VERSION_ID="13"
x86_64
4
===LOAD===
0.42 0.35 0.28 1/120 1234
===CPU===
23.50
===MEM===
8192 4096
===DISK===
100G 45G 45%
===UPTIME===
86400.50
===NET===
eth0: 1024000 100 0 0 0 0 0 0 2048000 200 0 0 0 0 0 0
===PROC===
  PID COMMAND         %CPU %MEM
 1234 nginx            5.2  1.4
===SVC===
nginx:active
sshd:active
"""


def test_parse_telemetry_output() -> None:
    parsed = parse_telemetry_output(SAMPLE_TELEMETRY)
    assert parsed["os_info"]["os_name"] == "Debian GNU/Linux"
    assert parsed["os_info"]["os_version"] == "13"
    assert parsed["cpu_usage_pct"] == 23.5
    assert parsed["memory_usage_pct"] == 50.0
    assert parsed["disk_usage_pct"] == 45.0
    assert parsed["services_status"]["nginx"] == "active"
    assert parsed["network_rx_bytes"] == 1024000


def test_collect_metrics_and_test_ssh(
    client: TestClient,
    admin_headers: dict[str, str],
    monkeypatch,
) -> None:
    srv_resp = client.post(
        "/api/servers",
        headers=admin_headers,
        json={
            "name": "deb13-node",
            "hostname": "deb13-node.local",
            "ip_address": "10.10.10.5",
            "credential": "ssh-pass",
            "managed_services": ["nginx"],
        },
    )
    server_id = srv_resp.json()["id"]

    async def fake_exec(**kwargs):
        cmd = kwargs["command"]
        if "uname -srm" in cmd:
            return SSHCommandResult(0, "Linux 6.12 x86_64", "", 12.4)
        return SSHCommandResult(0, SAMPLE_TELEMETRY, "", 42.0)

    monkeypatch.setattr(ssh_manager, "execute_command", fake_exec)

    test_resp = client.post(f"/api/servers/{server_id}/test-ssh", headers=admin_headers)
    assert test_resp.status_code == 200
    assert test_resp.json()["reachable"] is True

    collect_resp = client.post(f"/api/servers/{server_id}/collect", headers=admin_headers)
    assert collect_resp.status_code == 200
    assert collect_resp.json()["cpu_usage_pct"] == 23.5

    metrics_resp = client.get(f"/api/servers/{server_id}/metrics?range=1h", headers=admin_headers)
    assert metrics_resp.status_code == 200
    assert len(metrics_resp.json()) == 1
