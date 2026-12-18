from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.server import Server


def test_auth_bootstrap_and_rbac(client: TestClient, admin_headers: dict[str, str]) -> None:
    # Second public register must be blocked
    resp = client.post(
        "/api/auth/register",
        json={
            "username": "attacker",
            "email": "attacker@example.com",
            "password": "Password123!",
        },
    )
    assert resp.status_code == 403

    # Admin creates a viewer user
    resp = client.post(
        "/api/users",
        headers=admin_headers,
        json={
            "username": "viewer1",
            "email": "viewer1@example.com",
            "password": "ViewerPassword123!",
            "role": "viewer",
        },
    )
    assert resp.status_code == 201

    # Viewer logs in
    login_resp = client.post(
        "/api/auth/login",
        json={"username": "viewer1", "password": "ViewerPassword123!"},
    )
    assert login_resp.status_code == 200
    viewer_headers = {"Authorization": f"Bearer {login_resp.json()['access_token']}"}

    # Viewer cannot create a server
    srv_resp = client.post(
        "/api/servers",
        headers=viewer_headers,
        json={
            "name": "web-01",
            "hostname": "web-01.internal",
            "ip_address": "10.0.0.10",
        },
    )
    assert srv_resp.status_code == 403


def test_server_crud_and_credential_encryption(
    client: TestClient,
    admin_headers: dict[str, str],
    db_session: Session,
) -> None:
    secret_pw = "SuperSecretSSHPass!"
    create_resp = client.post(
        "/api/servers",
        headers=admin_headers,
        json={
            "name": "prod-api-01",
            "hostname": "prod-api-01.local",
            "ip_address": "192.168.10.50",
            "ssh_port": 22,
            "ssh_username": "healops",
            "auth_type": "password",
            "credential": secret_pw,
            "environment": "production",
            "managed_services": ["nginx", "uvicorn"],
        },
    )
    assert create_resp.status_code == 201
    data = create_resp.json()
    assert data["has_credential"] is True
    assert "credential" not in data
    assert "encrypted_credential" not in data

    # Verify DB stores encrypted value, not plaintext
    srv = db_session.query(Server).filter(Server.id == data["id"]).first()
    assert srv is not None
    assert srv.encrypted_credential != ""
    assert srv.encrypted_credential != secret_pw

    # Search & filter
    list_resp = client.get("/api/servers?search=prod-api&environment=production", headers=admin_headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1

    # Dashboard summary
    summary = client.get("/api/dashboard/summary", headers=admin_headers)
    assert summary.status_code == 200
    assert summary.json()["total_servers"] == 1
    assert summary.json()["unknown_servers"] == 1
