"""
weather.py: asks Open-Meteo for the weather in the city centre: right now (collector)
and hourly for the coming week (forecasts).

Why a separate module: the collector and the check script both need weather,
and keeping the HTTP details here means the rest of the app only sees a plain dict.
"""

import logging
import threading
import time
from datetime import UTC, datetime, timedelta

import pandas as pd
import requests

from app.config import settings

logger = logging.getLogger(__name__)

WEATHER_URL = "https://api.open-meteo.com/v1/forecast"
CURRENT_FIELDS = (
    "temperature_2m,precipitation,rain,weather_code,cloud_cover,wind_speed_10m,is_day"
)
REQUEST_TIMEOUT_S = 10
FORECAST_TIMEOUT_S = 5  # a visitor is waiting for this one, so it is also asked only once
RETRY_WAIT_S = 1.5
RETRYABLE_STATUSES = {429, 500, 502, 503, 504}


class WeatherError(Exception):
    """An Open-Meteo request failed."""


def _get_json(
    params: dict, attempts: int = 2, timeout_s: float = REQUEST_TIMEOUT_S
) -> dict:
    """GET Open-Meteo JSON; tries again on network/429/5xx errors if attempts allow."""
    last_error = ""
    for attempt in range(attempts):
        if attempt > 0:
            time.sleep(RETRY_WAIT_S)
        try:
            response = requests.get(WEATHER_URL, params=params, timeout=timeout_s)
        except requests.RequestException as error:
            last_error = f"Could not reach Open-Meteo ({type(error).__name__})"
            continue
        if response.status_code == 200:
            try:
                return response.json()
            except ValueError:
                raise WeatherError("Open-Meteo returned invalid JSON") from None
        last_error = f"Open-Meteo returned HTTP {response.status_code}"
        if response.status_code not in RETRYABLE_STATUSES:
            break
    raise WeatherError(last_error)


def fetch_current_weather() -> dict:
    """Return the current weather for the city centre (times are UTC)."""
    body = _get_json(
        {
            "latitude": settings.city_lat,
            "longitude": settings.city_lon,
            "current": CURRENT_FIELDS,
            "timezone": "UTC",
        }
    )
    try:
        current = body["current"]
        return {
            "temperature_c": current["temperature_2m"],
            "precipitation_mm": current["precipitation"],
            "rain_mm": current["rain"],
            "weather_code": current["weather_code"],
            "cloud_cover_pct": current["cloud_cover"],
            "wind_speed_kmh": current["wind_speed_10m"],
            "is_day": bool(current["is_day"]),
        }
    except (KeyError, TypeError) as error:
        raise WeatherError(f"Unexpected Open-Meteo current payload ({error})") from None


FORECAST_CACHE = timedelta(minutes=60)
RETRY_AFTER = timedelta(minutes=5)  # after a failed download
FORECAST_COLUMNS = ["hour_time", "rain_mm", "temperature_c"]
_forecast_cache: dict = {"fetched_at": None, "hours": None}
_forecast_lock = threading.Lock()


def _download_hourly_forecast() -> pd.DataFrame:
    """Hourly total precipitation + temperature from yesterday to 8 days ahead (UTC).

    Uses `precipitation` (rain + convective showers, not stratiform `rain` alone)
    and 8 forecast days so IST's 7th day (today + 6) stays covered between
    00:00 and 05:30 IST (18:30-23:59 UTC).
    """
    body = _get_json(
        {
            "latitude": settings.city_lat,
            "longitude": settings.city_lon,
            "hourly": "precipitation,temperature_2m",
            "past_days": 1,  # an IST day starts at 18:30 UTC the day before
            "forecast_days": 8,
            "timezone": "UTC",
        },
        attempts=1,
        timeout_s=FORECAST_TIMEOUT_S,
    )
    try:
        hourly = body["hourly"]
        return pd.DataFrame(
            {
                "hour_time": pd.to_datetime(hourly["time"], utc=True),
                "rain_mm": pd.to_numeric(
                    pd.Series(hourly["precipitation"]), errors="coerce"
                ),
                "temperature_c": pd.to_numeric(
                    pd.Series(hourly["temperature_2m"]), errors="coerce"
                ),
            }
        )
    except (KeyError, TypeError, ValueError) as error:
        raise WeatherError(
            f"Unexpected Open-Meteo forecast payload ({error})"
        ) from None


def get_hourly_forecast() -> pd.DataFrame:
    """Hourly precipitation + temperature for the coming week (UTC). Cached 60 min.

    If a refresh fails, keeps the previous cached forecast (if any) and retries
    after 5 minutes; if nothing is cached yet, returns an empty table so forecasts
    use safe defaults (no rain, 28 °C).
    """
    with _forecast_lock:  # one download at a time, even with many requests at once
        now = datetime.now(UTC)
        fetched_at = _forecast_cache["fetched_at"]
        if fetched_at and now - fetched_at < FORECAST_CACHE:
            return _forecast_cache["hours"]
        try:
            hours = _download_hourly_forecast()
        except WeatherError as error:
            logger.warning("Weather forecast unavailable: %s", error)
            # keep a previous valid forecast instead of wiping it on a transient blip
            previous = _forecast_cache["hours"]
            hours = (
                previous
                if previous is not None and not previous.empty
                else pd.DataFrame(columns=FORECAST_COLUMNS)
            )
            _forecast_cache.update(
                fetched_at=now - FORECAST_CACHE + RETRY_AFTER, hours=hours
            )
            return hours
        _forecast_cache.update(fetched_at=now, hours=hours)
        return hours
