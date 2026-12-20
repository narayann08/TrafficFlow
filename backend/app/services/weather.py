"""
weather.py: asks Open-Meteo for the weather in the city centre: right now (collector)
and hourly for the coming week (forecasts).

Why a separate module: the collector and the check script both need weather,
and keeping the HTTP details here means the rest of the app only sees a plain dict.
"""

import logging
import threading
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


class WeatherError(Exception):
    """An Open-Meteo request failed."""


def fetch_current_weather() -> dict:
    """Return the current weather for the city centre (times are UTC)."""
    try:
        response = requests.get(
            WEATHER_URL,
            params={
                "latitude": settings.city_lat,
                "longitude": settings.city_lon,
                "current": CURRENT_FIELDS,
                "timezone": "UTC",
            },
            timeout=REQUEST_TIMEOUT_S,
        )
    except requests.RequestException as error:
        raise WeatherError(
            f"Could not reach Open-Meteo ({type(error).__name__})"
        ) from None

    if response.status_code != 200:
        raise WeatherError(f"Open-Meteo returned HTTP {response.status_code}")

    current = response.json()["current"]
    return {
        "temperature_c": current["temperature_2m"],
        "precipitation_mm": current["precipitation"],
        "rain_mm": current["rain"],
        "weather_code": current["weather_code"],
        "cloud_cover_pct": current["cloud_cover"],
        "wind_speed_kmh": current["wind_speed_10m"],
        "is_day": bool(current["is_day"]),
    }


FORECAST_CACHE = timedelta(minutes=60)
RETRY_AFTER = timedelta(minutes=5)  # after a failed download
FORECAST_COLUMNS = ["hour_time", "rain_mm", "temperature_c"]
_forecast_cache: dict = {"fetched_at": None, "hours": None}
_forecast_lock = threading.Lock()


def _download_hourly_forecast() -> pd.DataFrame:
    """Hourly rain + temperature from yesterday to 7 days ahead (UTC hours)."""
    params = {
        "latitude": settings.city_lat,
        "longitude": settings.city_lon,
        "hourly": "rain,temperature_2m",
        "past_days": 1,  # an IST day starts at 18:30 UTC the day before
        "forecast_days": 7,
        "timezone": "UTC",
    }
    for attempt in (1, 2):  # one retry: a dropped connection happens now and then
        try:
            response = requests.get(
                WEATHER_URL, params=params, timeout=REQUEST_TIMEOUT_S
            )
            break
        except requests.RequestException as error:
            if attempt == 2:
                raise WeatherError(
                    f"Could not reach Open-Meteo ({type(error).__name__})"
                ) from None
    if response.status_code != 200:
        raise WeatherError(f"Open-Meteo returned HTTP {response.status_code}")
    hourly = response.json()["hourly"]
    return pd.DataFrame(
        {
            "hour_time": pd.to_datetime(hourly["time"], utc=True),
            "rain_mm": pd.to_numeric(pd.Series(hourly["rain"]), errors="coerce"),
            "temperature_c": pd.to_numeric(
                pd.Series(hourly["temperature_2m"]), errors="coerce"
            ),
        }
    )


def get_hourly_forecast() -> pd.DataFrame:
    """Hourly rain + temperature for the coming week (UTC). Cached for 60 minutes.

    If Open-Meteo fails, returns an empty table; forecasts then use safe defaults
    (no rain, 28 °C) and are retried on the next request.
    """
    with _forecast_lock:  # one download at a time, even with many requests at once
        now = datetime.now(UTC)
        fetched_at = _forecast_cache["fetched_at"]
        if fetched_at and now - fetched_at < FORECAST_CACHE:
            return _forecast_cache["hours"]
        try:
            hours = _download_hourly_forecast()
        except (WeatherError, KeyError, ValueError) as error:
            logger.warning("Weather forecast unavailable: %s", error)
            # remember the failure for a few minutes, so requests don't each wait 10 s
            hours = pd.DataFrame(columns=FORECAST_COLUMNS)
            _forecast_cache.update(
                fetched_at=now - FORECAST_CACHE + RETRY_AFTER, hours=hours
            )
            return hours
        _forecast_cache.update(fetched_at=now, hours=hours)
        return hours
