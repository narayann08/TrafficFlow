"""
dataset.py: loads the collected tile readings, joined with the weather at that time.

Who calls this:  ml/train.py (training), services/predictor.py (baseline forecasts),
                 scripts/score_forecasts.py (what really happened).
Why it exists:   one place that knows which collection and fields the models learn from.
"""

from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import pandas as pd

from app.config import settings
from app.db import get_db

READINGS = "tile_readings"  # the same readings the website shows
WEATHER_TOLERANCE = pd.Timedelta("60min")
MIN_SLOTS_FOR_A_DAY = 24  # a day counts as "a day of data" if half its slots exist
# Open-Meteo's `current` precipitation is a 15-minute accumulation, while `hourly`
# forecast precipitation is a 60-minute accumulation: multiply by 4 so training
# and live forecasting use the same mm/hour scale.
CURRENT_PRECIP_TO_HOURLY = 4.0
COLUMNS = [
    "hotspot_id",
    "slot_time",
    "local_date",
    "congestion_ratio",
    "rain_mm",
    "temperature_c",
]


def local_midnight_utc(local_date: date) -> datetime:
    """The UTC moment at which an IST calendar day starts."""
    start = datetime.combine(local_date, time(0, 0), tzinfo=ZoneInfo(settings.timezone))
    return start.astimezone(UTC)


def load_training_data(
    first_day: date | None = None, last_day: date | None = None
) -> pd.DataFrame:
    """Readings + weather, sorted by time. Days are IST dates and both ends are included.

    Returns columns: hotspot_id, slot_time (UTC), local_date (IST), congestion_ratio,
    rain_mm, temperature_c. Weather is the latest reading at or up to 60 min before.
    """
    query: dict = {}
    if first_day or last_day:
        query["slot_time"] = {}
        if first_day:
            query["slot_time"]["$gte"] = local_midnight_utc(first_day)
        if last_day:
            query["slot_time"]["$lt"] = local_midnight_utc(last_day + timedelta(days=1))

    database = get_db()
    readings = pd.DataFrame(
        list(
            database[READINGS].find(
                query,
                {"_id": 0, "hotspot_id": 1, "slot_time": 1, "congestion_ratio": 1},
            )
        )
    )
    if readings.empty:
        return pd.DataFrame(columns=COLUMNS)

    # weather from up to 60 min before the first reading may be the one it joins to
    weather_query: dict = {}
    if "slot_time" in query:
        weather_query["slot_time"] = dict(query["slot_time"])
        if "$gte" in weather_query["slot_time"]:
            weather_query["slot_time"]["$gte"] -= WEATHER_TOLERANCE.to_pytimedelta()
    weather = pd.DataFrame(
        list(
            database["weather"].find(
                weather_query,
                {
                    "_id": 0,
                    "slot_time": 1,
                    "precipitation_mm": 1,
                    "rain_mm": 1,
                    "temperature_c": 1,
                },
            )
        )
    )
    if weather.empty:
        weather = pd.DataFrame(columns=["slot_time", "rain_mm", "temperature_c"])
    else:
        # Prefer total precipitation (includes convective monsoon showers) over
        # stratiform rain alone, and scale 15-min current readings to hourly mm/hr.
        precip = pd.to_numeric(
            weather["precipitation_mm"]
            if "precipitation_mm" in weather.columns
            else pd.Series(index=weather.index, dtype=float),
            errors="coerce",
        )
        rain_only = pd.to_numeric(
            weather["rain_mm"]
            if "rain_mm" in weather.columns
            else pd.Series(index=weather.index, dtype=float),
            errors="coerce",
        )
        weather["rain_mm"] = precip.combine_first(rain_only) * CURRENT_PRECIP_TO_HOURLY
        weather = weather[["slot_time", "rain_mm", "temperature_c"]]

    # the same time unit on both sides, or merge_asof refuses to join them
    readings["slot_time"] = pd.to_datetime(readings["slot_time"], utc=True).dt.as_unit(
        "us"
    )
    weather["slot_time"] = pd.to_datetime(weather["slot_time"], utc=True).dt.as_unit(
        "us"
    )
    weather[["rain_mm", "temperature_c"]] = weather[
        ["rain_mm", "temperature_c"]
    ].astype(float)
    readings = readings.sort_values("slot_time", kind="stable")
    weather = weather.sort_values("slot_time", kind="stable")

    data = pd.merge_asof(
        readings,
        weather,
        on="slot_time",
        direction="backward",
        tolerance=WEATHER_TOLERANCE,
    )
    data["local_date"] = data["slot_time"].dt.tz_convert(settings.timezone).dt.date
    data["congestion_ratio"] = data["congestion_ratio"].astype(float)
    return data[COLUMNS].reset_index(drop=True)


def days_with_data(data: pd.DataFrame, since: date | None = None) -> int:
    """IST days that have at least half their slots (a partial first day doesn't count)."""
    if data.empty:
        return 0
    rows = data if since is None else data[data["local_date"] >= since]
    slots_per_day = rows.groupby("local_date")["slot_time"].nunique()
    return int((slots_per_day >= MIN_SLOTS_FOR_A_DAY).sum())
