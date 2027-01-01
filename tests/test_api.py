import pytest
from fastapi.testclient import TestClient

from backend.app import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("NETCHAOS_DB", str(tmp_path / "db"))
    with TestClient(app) as c:
        yield c


def test_validation(client):
    for body in [
        {"lab": True},
        {"pps": 0},
        {"download_loss_p": -0.1},
        {"loss_p": "50"},
        {"address": "xyz"},
    ]:
        assert client.post("/experiments", json=body).status_code == 422
    assert client.get("/experiments/1").status_code == 404
    assert client.put("/profiles/slow", json={"loss_p": 10}).json()["seed"] == 42
    assert client.get("/profiles").json()["slow"]["loss_p"] == 10
    assert client.delete("/profiles/slow").status_code == 204
    assert client.get("/openapi.json").status_code == 200


def test_controls(client):
    for i in range(3):
        assert client.post("/experiments", json={}).status_code == 201

    def act(id, a):
        return client.post(f"/experiments/{id}/{a}")

    assert act(1, "start").json()["status"] == "running"
    assert act(2, "start").status_code == 409
    assert act(1, "pause").json()["status"] == "paused"
    assert act(1, "resume").json()["status"] == "running"
    assert act(1, "stop").json()["status"] == "stopped"
    assert act(2, "cancel").json()["status"] == "cancelled"
    assert act(2, "start").status_code == 409
    act(3, "start")
    act(3, "pause")
    assert act(3, "cancel").json()["status"] == "cancelled"
    assert len(client.get("/compare?left=1&right=2").json()) == 2


def test_complete(client):
    client.post("/experiments", json={"duration": 3, "partition": True})
    client.post("/experiments/1/start")
    phases = set()
    with client.websocket_connect("/ws/1") as ws:
        while True:
            r = ws.receive_json()
            if r["result"]:
                phases.add(r["result"]["phase"])
            if r["status"] != "running":
                break
    assert r["status"] == "completed"
    assert phases == {"baseline", "chaos", "recovery"}
    assert r["result"]["chaos"]["loss_pct"] == 100
    assert r == client.get("/experiments").json()[0]
    assert "netchaos_simulation_sent" in client.get("/metrics").text
    for fmt, header in [
        ("pdf", b"%PDF"),
        ("csv", b"id,"),
        ("txt", b"{"),
        ("json", b"{"),
    ]:
        assert client.get("/experiments/1/report/" + fmt).content.startswith(header)


def test_failure(client, monkeypatch):
    monkeypatch.setenv("NETCHAOS_ENGINE", "/missing")
    client.post("/experiments", json={})
    assert client.post("/experiments/1/start").status_code == 503
    assert client.get("/experiments/1").json()["status"] == "failed"


def test_persistence_and_origin(tmp_path, monkeypatch):
    monkeypatch.setenv("NETCHAOS_DB", str(tmp_path / "db"))
    with TestClient(app) as c:
        assert (
            c.post(
                "/experiments", json={}, headers={"origin": "https://invalid.example"}
            ).status_code
            == 403
        )
        assert (
            c.post(
                "/experiments",
                content='{"loss_p":1e400}',
                headers={"content-type": "application/json"},
            ).status_code
            == 422
        )
        c.post("/experiments", json={})
        c.post("/experiments/1/cancel")
    with TestClient(app) as c:
        assert c.get("/experiments/1").json()["status"] == "cancelled"
