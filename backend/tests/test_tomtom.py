"""
test_tomtom.py: checks fetch_flow parsing, retries, request counting, and that
errors never leak the API key.

Why it exists: the key sits in the request URL, so error messages must be clean,
and retries must only happen for problems that can go away by themselves.
HTTP is faked with monkeypatch and a saved sample; no real TomTom request is made.
"""

import json
from collections.abc import Callable
from pathlib import Path

import pytest
import requests

from app.services import tomtom

SECRET = "SECRET-KEY-123"
SAMPLE_FILE = Path(__file__).parent / "fixtures" / "tomtom_flow_sample.json"


class FakeResponse:
    def __init__(self, status_code: int, body: dict | None = None) -> None:
        self.status_code = status_code
        self._body = body or {}

    def json(self) -> dict:
        return self._body


def fake_get_returning(statuses: list[int]) -> Callable[..., FakeResponse]:
    """A fake requests.get that answers with these HTTP statuses, one per call."""
    sample = json.loads(SAMPLE_FILE.read_text(encoding="utf-8"))
    remaining = list(statuses)

    def fake_get(*args: object, **kwargs: object) -> FakeResponse:
        return FakeResponse(remaining.pop(0), sample)

    return fake_get


@pytest.fixture(autouse=True)
def no_waiting(monkeypatch: pytest.MonkeyPatch) -> None:
    """Retries would sleep 2 s and 5 s; skip that in tests."""
    monkeypatch.setattr(tomtom.time, "sleep", lambda seconds: None)
    tomtom.reset_request_count()


def test_fetch_flow_renames_fields(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(requests, "get", fake_get_returning([200]))
    flow = tomtom.fetch_flow(23.0, 72.5)
    assert flow["current_speed_kmph"] == 18
    assert flow["free_flow_speed_kmph"] == 42
    assert flow["current_travel_time_s"] == 210
    assert flow["confidence"] == 0.93
    assert flow["road_closure"] is False
    assert flow["frc"] == "FRC2"


@pytest.mark.parametrize("status", [429, 500, 503])
def test_temporary_errors_are_retried(
    monkeypatch: pytest.MonkeyPatch, status: int
) -> None:
    monkeypatch.setattr(requests, "get", fake_get_returning([status, 200]))
    flow = tomtom.fetch_flow(23.0, 72.5)
    assert flow["current_speed_kmph"] == 18
    assert tomtom.request_count() == 2


@pytest.mark.parametrize("status", [400, 403, 404])
def test_client_errors_are_not_retried(
    monkeypatch: pytest.MonkeyPatch, status: int
) -> None:
    monkeypatch.setattr(requests, "get", fake_get_returning([status, 200]))
    with pytest.raises(tomtom.TomTomError):
        tomtom.fetch_flow(23.0, 72.5)
    assert tomtom.request_count() == 1


def test_gives_up_after_three_attempts(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(requests, "get", fake_get_returning([503, 503, 503]))
    with pytest.raises(tomtom.TomTomError) as error:
        tomtom.fetch_flow(23.0, 72.5)
    assert "after 3 attempts" in str(error.value)
    assert tomtom.request_count() == 3


def test_http_error_message_has_no_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(tomtom.settings, "tomtom_api_key", SECRET)
    monkeypatch.setattr(requests, "get", fake_get_returning([403]))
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
    assert "key=" not in str(error.value)
    assert tomtom.request_count() == 3  # network errors are retried
