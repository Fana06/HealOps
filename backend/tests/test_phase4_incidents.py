from fastapi.testclient import TestClient

from app.infrastructure.ssh_manager import SSHCommandResult, ssh_manager


HIGH_CPU_TELEMETRY = """===OS===
NAME="Debian GNU/Linux"
VERSION_ID="13"
x86_64
2
===LOAD===
3.50 2.80 2.10 2/100 999
===CPU===
92.40
===MEM===
4096 2048
===DISK===
50G 20G 40%
===UPTIME===
1200.0
===NET===
eth0: 100 1 0 0 0 0 0 0 200 1 0 0 0 0 0 0
===PROC===
  PID COMMAND         %CPU %MEM
  999 python3         88.0  10.0
===SVC===
nginx:failed
"""


def test_incident_detection_dedup_and_ack(
    client: TestClient,
    admin_headers: dict[str, str],
    monkeypatch,
) -> None:
    srv_resp = client.post(
        "/api/servers",
        headers=admin_headers,
        json={
            "name": "app-01",
            "hostname": "app-01.local",
            "ip_address": "10.10.20.1",
            "credential": "pass",
            "managed_services": ["nginx"],
            "cpu_threshold": 80.0,
        },
    )
    server_id = srv_resp.json()["id"]

    async def fake_exec(**kwargs):
        return SSHCommandResult(0, HIGH_CPU_TELEMETRY, "", 20.0)

    monkeypatch.setattr(ssh_manager, "execute_command", fake_exec)

    # First collection creates CPU & service incidents
    assert client.post(f"/api/servers/{server_id}/collect", headers=admin_headers).status_code == 200
    # Second collection must deduplicate, not create duplicates
    assert client.post(f"/api/servers/{server_id}/collect", headers=admin_headers).status_code == 200

    inc_resp = client.get("/api/incidents", headers=admin_headers)
    assert inc_resp.status_code == 200
    incidents = inc_resp.json()
    assert len(incidents) == 2
    assert all(i["occurrence_count"] == 2 for i in incidents)

    # Acknowledge one incident
    inc_id = incidents[0]["id"]
    ack_resp = client.post(f"/api/incidents/{inc_id}/acknowledge", headers=admin_headers)
    assert ack_resp.status_code == 200
    assert ack_resp.json()["status"] == "acknowledged"
