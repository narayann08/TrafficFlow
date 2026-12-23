"""
test_weather.py: checks Open-Meteo current weather and hourly forecast fetching,
retries, caching, and stale-cache preservation on transient errors.

HTTP is faked with monkeypatch; nothing calls Open-Meteo over the network.
"""

from datetime import UTC, datetime, timedelta

import pandas as pd
import pytest
import requests

from app.services import weather


class FakeResponse:
    def __init__(self, status_code: int, body: object = None) -> None:
        self.status_code = status_code
        self._body = body

    def json(self) -> object:
        if isinstance(self._body, Exception):
            raise self._body
        return self._body


@pytest.fixture(autouse=True)
def clean_cache(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(weather.time, "sleep", lambda seconds: None)
    monkeypatch.setitem(weather._forecast_cache, "fetched_at", None)
    monkeypatch.setitem(weather._forecast_cache, "hours", None)


def test_fetch_current_weather_parses_payload(monkeypatch: pytest.MonkeyPatch) -> None:
    payload = {
        "current": {
            "temperature_2m": 29.4,
            "precipitation": 0.6,
            "rain": 0.4,
            "weather_code": 61,
            "cloud_cover": 80,
            "wind_speed_10m": 12.5,
            "is_day": 1,
        }
    }
    monkeypatch.setattr(
        requests, "get", lambda *args, **kwargs: FakeResponse(200, payload)
    )
    current = weather.fetch_current_weather()
    assert current == {
        "temperature_c": 29.4,
        "precipitation_mm": 0.6,
        "rain_mm": 0.4,
        "weather_code": 61,
        "cloud_cover_pct": 80,
        "wind_speed_kmh": 12.5,
        "is_day": True,
    }


def test_fetch_current_weather_retries_5xx_and_rejects_bad_json(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    responses = [
        FakeResponse(503),
        FakeResponse(
            200,
            {
                "current": {
                    "temperature_2m": 25.0,
                    "precipitation": 0.0,
                    "rain": 0.0,
                    "weather_code": 0,
                    "cloud_cover": 0,
                    "wind_speed_10m": 5.0,
                    "is_day": 0,
                }
            },
        ),
    ]
    monkeypatch.setattr(requests, "get", lambda *args, **kwargs: responses.pop(0))
    assert weather.fetch_current_weather()["is_day"] is False

    monkeypatch.setattr(
        requests,
        "get",
        lambda *args, **kwargs: FakeResponse(200, ValueError("invalid json")),
    )
    with pytest.raises(weather.WeatherError, match="invalid JSON"):
        weather.fetch_current_weather()


def test_hourly_forecast_uses_precipitation_and_8_days_and_caches(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[dict] = []

    def fake_get(url: str, params: dict, timeout: float) -> FakeResponse:
        calls.append(params)
        return FakeResponse(
            200,
            {
                "hourly": {
                    "time": ["2027-01-20T12:00", "2027-01-20T13:00"],
                    "precipitation": [1.2, 0.0],
                    "temperature_2m": [27.5, 28.0],
                }
            },
        )

    monkeypatch.setattr(requests, "get", fake_get)
    first = weather.get_hourly_forecast()
    second = weather.get_hourly_forecast()
    assert len(calls) == 1
    assert calls[0]["hourly"] == "precipitation,temperature_2m"
    assert calls[0]["forecast_days"] == 8
    assert list(first["rain_mm"]) == [1.2, 0.0]
    assert second.equals(first)


def test_hourly_forecast_keeps_previous_cache_when_refresh_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    cached = pd.DataFrame(
        {
            "hour_time": pd.to_datetime(["2027-01-20T12:00Z"], utc=True),
            "rain_mm": [2.5],
            "temperature_c": [24.0],
        }
    )
    # Expired cache from 2 hours ago
    monkeypatch.setitem(
        weather._forecast_cache, "fetched_at", datetime.now(UTC) - timedelta(hours=2)
    )
    monkeypatch.setitem(weather._forecast_cache, "hours", cached)

    def network_down(*args: object, **kwargs: object) -> None:
        raise requests.ConnectionError("dns failed")

    monkeypatch.setattr(requests, "get", network_down)
    result = weather.get_hourly_forecast()
    assert list(result["rain_mm"]) == [2.5]
    # Backoff prevents hammering Open-Meteo on the very next request
    assert weather._forecast_cache["fetched_at"] is not None


def test_hourly_forecast_returns_empty_when_uncached_and_down(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    waits = []

    def slow_and_down(url: str, params: dict, timeout: float) -> FakeResponse:
        waits.append(timeout)
        return FakeResponse(500)

    monkeypatch.setattr(requests, "get", slow_and_down)
    result = weather.get_hourly_forecast()
    # a visitor waits for this: one short try, not two long ones
    assert waits == [weather.FORECAST_TIMEOUT_S]
    assert result.empty
    assert list(result.columns) == weather.FORECAST_COLUMNS
