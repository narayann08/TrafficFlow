"""
weather.py: asks Open-Meteo for the weather right now in the city centre.

Why a separate module: the collector and the check script both need weather,
and keeping the HTTP details here means the rest of the app only sees a plain dict.
"""

import requests

from app.config import settings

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
