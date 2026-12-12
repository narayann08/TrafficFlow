"""
test_api_health.py: checks that GET /api/health reports the database and data state honestly.

Why it exists: v1 crashed when MongoDB was down; v2 must answer 503 instead, and
must say "degraded" when the collector has stopped. The database is faked
(mongomock + monkeypatch), so these tests never touch Atlas.
"""

from collections.abc import Callable
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app
from tests.conftest import current_slot


def test_health_ok_when_data_is_fresh(
    client: TestClient, seeded_db: object, monkeypatch: pytest.MonkeyPatch
) -> None:
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["db"] == "connected"
    assert body["data"]["is_fresh"] is True
    assert body["data"]["days_collected"] >= 1
    assert body["data"]["active_hotspots"] == 10


def test_health_degraded_when_stale(
    client: TestClient, add_reading: Callable[..., datetime]
) -> None:
    add_reading(slot_time=current_slot() - timedelta(hours=3))
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "degraded"
    assert body["data"]["is_fresh"] is False
    assert body["data"]["minutes_since_last_reading"] >= 180


def test_health_degraded_with_no_data_yet(client: TestClient) -> None:
    body = client.get("/api/health").json()
    assert body["status"] == "degraded"
    assert body["data"]["last_slot_time"] is None
    assert body["data"]["days_collected"] == 0


def test_health_reports_down_instead_of_crashing(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(db, "ping", lambda: False)
    response = client.get("/api/health")
    assert response.status_code == 503
    assert response.json()["status"] == "down"
    assert "data" not in response.json()


def test_server_starts_when_mongodb_is_down(monkeypatch: pytest.MonkeyPatch) -> None:
    from pymongo.errors import ServerSelectionTimeoutError

    def unreachable() -> None:
        raise ServerSelectionTimeoutError("no servers found")

    monkeypatch.setattr("app.main.create_indexes", unreachable)
    monkeypatch.setattr(db, "ping", lambda: False)
    with TestClient(app) as started_client:  # `with` runs the startup code
        assert started_client.get("/api/health").status_code == 503
