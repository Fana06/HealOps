from fastapi.testclient import TestClient

from app.infrastructure.ssh_manager import SSHCommandResult, ssh_manager


def test_recovery_allowlist_and_approval_workflow(
    client: TestClient,
    admin_headers: dict[str, str],
    monkeypatch,
) -> None:
    srv_resp = client.post(
        "/api/servers",
        headers=admin_headers,
        json={
            "name": "worker-01",
            "hostname": "worker-01.local",
            "ip_address": "10.10.30.1",
            "credential": "pass",
            "managed_services": ["nginx"],
            "protected_services": ["sshd", "postgresql"],
        },
    )
    server_id = srv_resp.json()["id"]

    # Protected service must be blocked
    blocked_resp = client.post(
        "/api/recovery/trigger",
        headers=admin_headers,
        json={
            "server_id": server_id,
            "action_type": "restart_service",
            "target_service": "sshd",
        },
    )
    assert blocked_resp.status_code == 400
    assert "protected" in blocked_resp.json()["detail"].lower()

    # Unmanaged service must be blocked
    unmanaged_resp = client.post(
        "/api/recovery/trigger",
        headers=admin_headers,
        json={
            "server_id": server_id,
            "action_type": "restart_service",
            "target_service": "redis",
        },
    )
    assert unmanaged_resp.status_code == 400

    # Managed service creates pending_approval execution
    trigger_resp = client.post(
        "/api/recovery/trigger",
        headers=admin_headers,
        json={
            "server_id": server_id,
            "action_type": "restart_service",
            "target_service": "nginx",
        },
    )
    assert trigger_resp.status_code == 201
    exec_data = trigger_resp.json()
    assert exec_data["status"] == "pending_approval"

    async def fake_exec(**kwargs):
        cmd = kwargs["command"]
        if "systemctl is-active" in cmd:
            return SSHCommandResult(0, "active\n", "", 5.0)
        return SSHCommandResult(0, "ok\n", "", 15.0)

    monkeypatch.setattr(ssh_manager, "execute_command", fake_exec)

    # Approve and verify execution succeeds
    approve_resp = client.post(
        f"/api/recovery/executions/{exec_data['id']}/approve",
        headers=admin_headers,
    )
    assert approve_resp.status_code == 200
    approved = approve_resp.json()
    assert approved["status"] == "succeeded"
    assert approved["verification_output"] == "active"
