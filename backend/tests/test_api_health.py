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
from app.ml.dataset import local_midnight_utc
from app.services import predictor
from app.timeutil import today_local
from tests.conftest import current_slot


def test_health_ok_when_data_is_fresh(
    client: TestClient, seeded_db: object, monkeypatch: pytest.MonkeyPatch
) -> None:
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["db"] == "connected"
    assert body["data"]["is_fresh"] is True
    assert body["data"]["days_collected"] == 0  # today is not complete yet
    assert body["model"]["method"] in {"model", "baseline", "none"}
    assert body["data"]["active_hotspots"] == 40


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


def test_health_says_when_the_newest_slot_was_really_read(
    client: TestClient, add_reading: Callable[..., datetime]
) -> None:
    slot = current_slot()
    # an old reading that was saved late must not win over the newest slot
    add_reading(
        slot_time=slot - timedelta(minutes=30), fetch_delay=timedelta(minutes=50)
    )
    add_reading("paldi-cross-roads", slot_time=slot)
    add_reading("iskcon-cross-roads", slot_time=slot, fetch_delay=timedelta(minutes=9))
    data = client.get("/api/health").json()["data"]
    assert datetime.fromisoformat(data["last_slot_time"]) == slot
    assert datetime.fromisoformat(data["last_fetched_at"]) == slot + timedelta(
        minutes=9
    )


def test_complete_days_count_from_half_the_slots(
    client: TestClient, add_reading: Callable[..., datetime]
) -> None:
    midnight = local_midnight_utc(today_local())
    for slot in range(1, 25):  # 24 slots of yesterday: half a day counts
        add_reading(slot_time=midnight - timedelta(minutes=30 * slot))
    for slot in range(49, 59):  # only 10 slots of the day before: doesn't count
        add_reading(slot_time=midnight - timedelta(minutes=30 * slot))
    assert client.get("/api/health").json()["data"]["days_collected"] == 1


def test_health_degraded_with_no_data_yet(client: TestClient) -> None:
    body = client.get("/api/health").json()
    assert body["status"] == "degraded"
    assert body["data"]["last_slot_time"] is None
    assert body["data"]["last_fetched_at"] is None
    assert body["data"]["days_collected"] == 0


def test_health_reports_down_instead_of_crashing(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(db, "ping", lambda: False)
    response = client.get("/api/health")
    assert response.status_code == 503
    assert response.json()["status"] == "down"
    assert "data" not in response.json()


def test_health_says_down_when_no_database_is_configured(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(db, "_database", None)
    monkeypatch.setattr(db.settings, "mongodb_uri", "")
    response = TestClient(app).get("/api/health")
    assert response.status_code == 503
    assert response.json()["status"] == "down"


def test_server_starts_when_mongodb_is_down(monkeypatch: pytest.MonkeyPatch) -> None:
    from pymongo.errors import ServerSelectionTimeoutError

    def unreachable() -> None:
        raise ServerSelectionTimeoutError("no servers found")

    monkeypatch.setattr("app.main.create_indexes", unreachable)
    monkeypatch.setattr(predictor, "reload", unreachable)  # the model can't load either
    monkeypatch.setattr(db, "ping", lambda: False)
    with TestClient(app) as started_client:  # `with` runs the startup code
        assert started_client.get("/api/health").status_code == 503


def test_unhandled_500_keeps_cors_header_and_standard_error_shape(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def boom() -> dict:
        raise RuntimeError("unexpected crash")

    monkeypatch.setattr("app.services.traffic_data.get_live_overview", boom)
    response = client.get(
        "/api/traffic/live", headers={"Origin": "http://localhost:3000"}
    )
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "INTERNAL_ERROR"
    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"
