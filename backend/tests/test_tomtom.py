"""
test_tomtom.py: checks fetch_flow parsing and that errors never leak the API key.

Why it exists: the key sits in the request URL, so error messages must be clean.
HTTP is faked with monkeypatch; no real TomTom request is made.
"""

import pytest
import requests

from app.services import tomtom

SECRET = "SECRET-KEY-123"


class FakeResponse:
    def __init__(self, status_code: int, body: dict | None = None) -> None:
        self.status_code = status_code
        self._body = body or {}

    def json(self) -> dict:
        return self._body


def test_fetch_flow_renames_fields(monkeypatch: pytest.MonkeyPatch) -> None:
    body = {
        "flowSegmentData": {
            "frc": "FRC2",
            "currentSpeed": 18,
            "freeFlowSpeed": 42,
            "currentTravelTime": 210,
            "freeFlowTravelTime": 90,
            "confidence": 0.93,
            "roadClosure": False,
            "coordinates": {"coordinate": [{"latitude": 1.0, "longitude": 2.0}]},
        }
    }
    monkeypatch.setattr(requests, "get", lambda *a, **k: FakeResponse(200, body))
    flow = tomtom.fetch_flow(23.0, 72.5)
    assert flow["current_speed_kmph"] == 18
    assert flow["free_flow_speed_kmph"] == 42
    assert flow["frc"] == "FRC2"


def test_http_error_message_has_no_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(tomtom.settings, "tomtom_api_key", SECRET)
    monkeypatch.setattr(requests, "get", lambda *a, **k: FakeResponse(403))
    with pytest.raises(tomtom.TomTomError) as error:
        tomtom.fetch_flow(23.0, 72.5)
    assert "403" in str(error.value)
    assert SECRET not in str(error.value)


def test_network_error_message_has_no_key(monkeypatch: pytest.MonkeyPatch) -> None:
    def fail(*args: object, **kwargs: object) -> None:
        raise requests.ConnectionError(f"https://x?key={SECRET}")

    monkeypatch.setattr(requests, "get", fail)
    with pytest.raises(tomtom.TomTomError) as error:
        tomtom.fetch_flow(23.0, 72.5)
    assert SECRET not in str(error.value)
