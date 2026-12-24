"""
test_collector.py: checks slot rounding, reading documents, no duplicates on
re-runs, failure handling, the collect_once exit code and the admin endpoint.

Why it exists: gaps, duplicates or wrong timestamps would spoil all later phases.
MongoDB is faked with mongomock and TomTom/Open-Meteo with the saved sample;
these tests never touch Atlas or call a real API.
"""

import json
import sys
from datetime import UTC, datetime
from pathlib import Path

import mongomock
import pytest
from fastapi.testclient import TestClient
from pymongo.errors import DuplicateKeyError, ServerSelectionTimeoutError

from app import db
from app.config import Settings
from app.hotspots import load_point_hotspots as load_hotspots
from app.main import app
from app.routers import admin
from app.services import collector, flow_tiles, point_collector, tomtom, weather
from scripts import collect_once

SAMPLE_FILE = Path(__file__).parent / "fixtures" / "tomtom_flow_sample.json"
SAMPLE_FLOW = tomtom.parse_flow(json.loads(SAMPLE_FILE.read_text(encoding="utf-8")))
SAMPLE_WEATHER = {"temperature_c": 27.4, "rain_mm": 0.0, "weather_code": 1}
SLOT = datetime(2027, 1, 20, 12, 30, tzinfo=UTC)


@pytest.fixture
def fake_db(monkeypatch: pytest.MonkeyPatch) -> mongomock.Database:
    """A fresh in-memory database, plus fake TomTom and weather answers."""
    database = mongomock.MongoClient(tz_aware=True)["trafficflow_test"]
    monkeypatch.setattr(db, "_database", database)
    monkeypatch.setattr(tomtom, "fetch_flow", lambda lat, lon: dict(SAMPLE_FLOW))
    monkeypatch.setattr(weather, "fetch_current_weather", lambda: dict(SAMPLE_WEATHER))
    monkeypatch.setattr(flow_tiles, "fetch_tile", lambda tile: [])
    monkeypatch.setattr(collector.settings, "collect_point_readings", True)
    return database


def test_round_down_to_slot() -> None:
    moment = datetime(2027, 1, 20, 10, 43, 12, 500, tzinfo=UTC)
    assert collector.round_down_to_slot(moment, 30) == datetime(
        2027, 1, 20, 10, 30, tzinfo=UTC
    )
    assert collector.round_down_to_slot(moment, 15).minute == 30
    assert collector.round_down_to_slot(moment.replace(minute=29), 30).minute == 0


def test_make_reading_adds_ratio_and_level() -> None:
    reading = point_collector.make_reading("paldi-cross-roads", SLOT, SAMPLE_FLOW)
    assert reading["congestion_ratio"] == 0.429  # 18 / 42
    assert reading["level"] == "high"
    assert reading["slot_time"] == SLOT
    assert reading["source"] == "tomtom"
    assert "segment_coordinates" not in reading


def test_two_runs_in_one_slot_give_no_duplicates(fake_db: mongomock.Database) -> None:
    db.create_indexes()
    collector.run_collection("manual")
    collector.run_collection("manual")
    hotspot_count = len(load_hotspots(active_only=True))
    assert fake_db["readings"].count_documents({}) == hotspot_count
    assert fake_db["weather"].count_documents({}) == 1
    assert fake_db["collection_runs"].count_documents({}) == 2


def test_point_readings_are_off_unless_asked_for(
    fake_db: mongomock.Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert Settings.model_fields["collect_point_readings"].default is False
    monkeypatch.setattr(collector.settings, "collect_point_readings", False)

    def no_request(lat: float, lon: float) -> dict:
        raise AssertionError("TomTom must not be asked about single points")

    monkeypatch.setattr(tomtom, "fetch_flow", no_request)
    tiles = {
        "junctions_ok": 40,
        "junctions_total": 40,
        "tiles_fetched": 7,
        "errors": [],
    }
    monkeypatch.setattr(collect_once, "run_tile_collection", lambda slot: tiles)
    assert run_script(monkeypatch) == 0  # nothing asked, so nothing failed
    assert fake_db["readings"].count_documents({}) == 0
    assert fake_db["weather"].count_documents({}) == 1  # the weather still counts
    run = fake_db["collection_runs"].find_one()
    assert (run["hotspots_ok"], run["hotspots_failed"]) == (0, 0)


def test_unique_index_rejects_duplicate_readings(fake_db: mongomock.Database) -> None:
    db.create_indexes()
    fake_db["readings"].insert_one({"hotspot_id": "a", "slot_time": SLOT})
    with pytest.raises(DuplicateKeyError):
        fake_db["readings"].insert_one({"hotspot_id": "a", "slot_time": SLOT})


def test_one_failing_hotspot_does_not_stop_the_others(
    fake_db: mongomock.Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    first_id = load_hotspots()[0]["id"]
    first_lat = load_hotspots()[0]["lat"]

    def flaky_fetch(lat: float, lon: float) -> dict:
        if lat == first_lat:
            raise tomtom.TomTomError("TomTom returned HTTP 503")
        return dict(SAMPLE_FLOW)

    monkeypatch.setattr(tomtom, "fetch_flow", flaky_fetch)
    summary = collector.run_collection("manual")
    assert summary["hotspots_failed"] == 1
    assert summary["hotspots_ok"] == len(load_hotspots()) - 1
    assert summary["errors"] == [
        {"hotspot_id": first_id, "error": "TomTom returned HTTP 503"}
    ]
    saved_run = fake_db["collection_runs"].find_one()
    assert saved_run["errors"] == summary["errors"]
    assert "_id" not in summary


@pytest.mark.parametrize(
    ("nearby_closed", "closed", "level"),
    [
        ([False], False, "high"),  # closed kilometres away: the speed decides
        ([False, True], True, "heavy"),  # really closed at the junction
        ([], True, "heavy"),  # no roads in the tiles: believe TomTom
        (None, True, "heavy"),  # tiles unavailable: believe TomTom
    ],
)
def test_closure_only_counts_at_the_junction(
    fake_db: mongomock.Database,
    monkeypatch: pytest.MonkeyPatch,
    nearby_closed: list[bool] | None,
    closed: bool,
    level: str,
) -> None:
    def fake_tile(tile: tuple) -> list:
        if nearby_closed is None:
            raise tomtom.TomTomError("Tile failed: HTTP 503")
        return []

    roads = [
        {"road_type": "Major road", "ratio": 0.5, "closed": is_closed, "metres": 100}
        for is_closed in nearby_closed or []
    ]
    flow = {**SAMPLE_FLOW, "road_closure": True}
    monkeypatch.setattr(tomtom, "fetch_flow", lambda lat, lon: dict(flow))
    monkeypatch.setattr(flow_tiles, "fetch_tile", fake_tile)
    monkeypatch.setattr(flow_tiles, "roads_near", lambda lat, lon, tiles: roads)
    collector.run_collection("manual")
    reading = fake_db["readings"].find_one()
    assert reading["road_closure"] is closed
    assert reading["level"] == level


def test_weather_failure_is_recorded(
    fake_db: mongomock.Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    def no_weather() -> dict:
        raise weather.WeatherError("Open-Meteo returned HTTP 500")

    monkeypatch.setattr(weather, "fetch_current_weather", no_weather)
    summary = collector.run_collection("manual")
    assert summary["weather_ok"] is False
    assert summary["hotspots_failed"] == 0


def test_a_database_error_is_logged_without_the_cluster_address(
    fake_db: mongomock.Database,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    def unreachable(*args: object, **kwargs: object) -> None:
        raise ServerSelectionTimeoutError("cluster0.abcde.mongodb.net:27017: timed out")

    monkeypatch.setattr(fake_db["weather"], "update_one", unreachable)
    monkeypatch.setattr(fake_db["readings"], "update_one", unreachable)
    assert collector.save_weather(fake_db, SLOT) is False
    _, errors = point_collector.save_hotspots(fake_db, SLOT)
    assert {error["error"] for error in errors} == {"ServerSelectionTimeoutError"}
    assert "Weather failed: ServerSelectionTimeoutError" in caplog.text
    assert "mongodb.net" not in caplog.text


def run_script(monkeypatch: pytest.MonkeyPatch) -> int:
    monkeypatch.setattr(sys, "argv", ["collect_once", "--trigger", "manual"])
    return collect_once.main()


def test_collect_once_exit_code(
    fake_db: mongomock.Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    tiles = {
        "junctions_ok": 40,
        "junctions_total": 40,
        "tiles_fetched": 7,
        "errors": [],
    }
    monkeypatch.setattr(collect_once, "run_tile_collection", lambda slot: tiles)
    assert run_script(monkeypatch) == 0

    tiles["junctions_ok"] = 0
    assert run_script(monkeypatch) == 1  # the website would go stale -> red run
    tiles["junctions_ok"] = 40

    def always_fail(lat: float, lon: float) -> dict:
        raise tomtom.TomTomError("TomTom returned HTTP 403")

    monkeypatch.setattr(tomtom, "fetch_flow", always_fail)
    assert run_script(monkeypatch) == 1  # every hotspot failed -> red run


def test_collect_once_fails_when_mongodb_is_unreachable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def unreachable() -> None:
        raise ServerSelectionTimeoutError("no servers found")

    monkeypatch.setattr(collect_once, "create_indexes", unreachable)
    assert run_script(monkeypatch) == 1


def test_admin_collect_needs_the_right_token(monkeypatch: pytest.MonkeyPatch) -> None:
    client = TestClient(app)
    monkeypatch.setattr(
        admin, "run_collection", lambda trigger: {"trigger": trigger, "slot_time": SLOT}
    )
    monkeypatch.setattr(admin, "run_tile_collection", lambda slot: {"junctions_ok": 40})
    monkeypatch.setattr(admin.settings, "admin_token", "")
    assert client.post("/api/admin/collect").status_code == 401  # disabled

    monkeypatch.setattr(admin.settings, "admin_token", "right-token")
    wrong = client.post("/api/admin/collect", headers={"X-Admin-Token": "wrong"})
    assert wrong.status_code == 401
    assert wrong.json()["error"]["code"] == "UNAUTHORIZED"

    right = client.post("/api/admin/collect", headers={"X-Admin-Token": "right-token"})
    assert right.status_code == 200
    assert right.json()["trigger"] == "admin-endpoint"
    assert right.json()["tiles"] == {"junctions_ok": 40}  # what the website shows
