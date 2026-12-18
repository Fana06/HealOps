from fastapi.testclient import TestClient


def test_root_endpoint(client: TestClient) -> None:
    resp = client.get("/")
    assert resp.status_code == 200
    assert resp.json()["message"] == "HealOps API is running"
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("X-Frame-Options") == "DENY"


def test_health_endpoint(client: TestClient, monkeypatch) -> None:
    from tests.conftest import test_engine
    from app.api.routes import health as health_route

    monkeypatch.setattr(health_route, "engine", test_engine)
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "healthy", "database": "available"}
