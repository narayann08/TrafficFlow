"""
test_api_hotspots.py: checks the hotspot list, hotspot detail and the shared error format.

Why it exists: the website builds its junction list and detail page from these answers,
and every failure must look the same: {"error": {"code", "message"}}.
"""

from collections.abc import Callable
from datetime import datetime

import pytest
from fastapi.testclient import TestClient
from pymongo.errors import ServerSelectionTimeoutError

from app.services import traffic_data
from tests.conftest import HOTSPOT_ID


def test_list_has_only_public_fields(client: TestClient) -> None:
    hotspots = client.get("/api/hotspots").json()["hotspots"]
    assert len(hotspots) == 40
    assert set(hotspots[0]) == {"id", "name", "name_gu", "area", "lat", "lon"}


def test_every_junction_has_its_own_gujarati_name(client: TestClient) -> None:
    names = [h["name_gu"] for h in client.get("/api/hotspots").json()["hotspots"]]
    assert len(set(names)) == 40
    # only Gujarati letters and spaces: no English left over from copying
    assert all(char == " " or "\u0a80" <= char <= "\u0aff" for name in names for char in name)


def test_detail_has_latest_reading(
    client: TestClient, add_reading: Callable[..., datetime]
) -> None:
    add_reading(ratio=0.5, level="high")
    body = client.get(f"/api/hotspots/{HOTSPOT_ID}").json()
    assert body["hotspot"]["id"] == HOTSPOT_ID
    assert body["latest"]["congestion_ratio"] == 0.5
    assert body["latest"]["slowest_ratio"] == 0.25
    assert body["latest"]["road_closure"] is False
    assert body["latest"]["is_stale"] is False
    assert body["latest"]["slot_time"].endswith("Z")


def test_partly_closed_road_is_shown_but_keeps_the_level(
    client: TestClient, add_reading: Callable[..., datetime]
) -> None:
    add_reading(ratio=0.9, level="low", closed_m=40)
    latest = client.get(f"/api/hotspots/{HOTSPOT_ID}").json()["latest"]
    assert latest["road_closure"] is True
    assert latest["level"] == "low"


def test_point_readings_are_not_shown(client: TestClient, fake_db: object) -> None:
    fake_db["readings"].insert_one({"hotspot_id": HOTSPOT_ID})
    assert client.get(f"/api/hotspots/{HOTSPOT_ID}").json()["latest"] is None


def test_detail_latest_is_null_without_readings(client: TestClient) -> None:
    body = client.get(f"/api/hotspots/{HOTSPOT_ID}").json()
    assert body["latest"] is None


def test_unknown_hotspot_returns_404(client: TestClient) -> None:
    for path in ("/api/hotspots/does-not-exist", "/api/traffic/does-not-exist/history"):
        response = client.get(path)
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "HOTSPOT_NOT_FOUND"


def test_unknown_path_uses_the_error_shape(client: TestClient) -> None:
    response = client.get("/api/nothing-here")
    assert response.status_code == 404
    assert set(response.json()["error"]) == {"code", "message"}


def test_database_error_becomes_503(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def broken(hotspot_id: str) -> None:
        raise ServerSelectionTimeoutError("secret-host:27017 unreachable")

    monkeypatch.setattr(traffic_data, "get_latest_reading", broken)
    response = client.get(f"/api/hotspots/{HOTSPOT_ID}")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "DB_UNAVAILABLE"
    assert "secret-host" not in response.text  # details stay in the server log


def test_unexpected_error_hides_details(
    quiet_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def broken(hotspot_id: str) -> None:
        raise RuntimeError("secret internal detail")

    monkeypatch.setattr(traffic_data, "get_latest_reading", broken)
    response = quiet_client.get(f"/api/hotspots/{HOTSPOT_ID}")
    assert response.status_code == 500
    assert response.json() == {
        "error": {
            "code": "INTERNAL_ERROR",
            "message": "Something went wrong on our side.",
        }
    }
