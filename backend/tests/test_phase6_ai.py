from fastapi.testclient import TestClient


def test_ai_log_analysis_and_ask(client: TestClient, admin_headers: dict[str, str]) -> None:
    log_resp = client.post(
        "/api/ai/analyze-logs",
        headers=admin_headers,
        json={
            "logs": "kernel: Out of memory: Killed process 4412 (python3) total-vm:2048000kB",
            "question": "Why did the process crash?",
        },
    )
    assert log_resp.status_code == 200
    data = log_resp.json()
    assert "OOM" in data["diagnosis"]
    assert data["provider"] == "heuristic"
    assert len(data["recommended_actions"]) >= 1

    ask_resp = client.post(
        "/api/ai/ask",
        headers=admin_headers,
        json={"question": "Summarize current fleet health"},
    )
    assert ask_resp.status_code == 200

    list_resp = client.get("/api/ai/analyses", headers=admin_headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 2
