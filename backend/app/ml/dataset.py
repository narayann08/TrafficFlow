"""
dataset.py: loads the table the models learn from: every reading, with the weather
at that moment.

Who calls this:  scripts/train_models.py (training), services/predictor.py (the daily
                 baseline), and others for "which days are complete".
Why it exists:   one place that knows which collections and fields the models learn from.

One row of the result = one junction in one half hour:

    hotspot_id  slot_time (UTC)   local_date  congestion_ratio  rain_mm  temperature_c
    paldi...    2026-12-14 03:30  2026-12-14  0.62              0.0      21.4
"""

from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import pandas as pd

from app.config import settings
from app.db import get_db
from app.timeutil import to_local_times, to_utc_times

READINGS = "tile_readings"  # the same readings the website shows
WEATHER_TOLERANCE = timedelta(minutes=60)  # older weather than this is not used
MIN_SLOTS_FOR_A_DAY = 24  # a day counts as "a full day" if half its 48 slots exist
# Open-Meteo's current rain is the sum of 15 minutes, its hourly forecast the sum of 60.
# Times 4 gives both the same unit (mm per hour).
CURRENT_PRECIP_TO_HOURLY = 4.0
COLUMNS = [
    "hotspot_id",
    "slot_time",
    "local_date",
    "congestion_ratio",
    "rain_mm",
    "temperature_c",
]


def load_training_data(
    first_day: date | None = None, last_day: date | None = None
) -> pd.DataFrame:
    """Readings with their weather, oldest first. Both days are Indian dates and included."""
    readings = load_readings(first_day, last_day)
    if readings.empty:
        return pd.DataFrame(columns=COLUMNS)
    weather = load_weather(first_day, last_day)

    # For each reading, the newest weather at or before it, at most 60 minutes old.
    # (A normal join needs equal times; the two are not always saved at the same time.)
    data = pd.merge_asof(
        readings,
        weather,
        on="slot_time",
        direction="backward",
        tolerance=pd.Timedelta(WEATHER_TOLERANCE),
    )
    data["local_date"] = to_local_times(data["slot_time"]).dt.date
    return data[COLUMNS].reset_index(drop=True)


def load_readings(first_day: date | None, last_day: date | None) -> pd.DataFrame:
    """hotspot_id, slot_time and congestion_ratio of every reading, oldest first."""
    fields = ["hotspot_id", "slot_time", "congestion_ratio"]
    rows = get_db()[READINGS].find(
        time_filter(first_day, last_day), {"_id": 0, **dict.fromkeys(fields, 1)}
    )
    readings = pd.DataFrame(list(rows), columns=fields)
    readings["slot_time"] = to_utc_times(readings["slot_time"])
    readings["congestion_ratio"] = readings["congestion_ratio"].astype(float)
    return readings.sort_values("slot_time", kind="stable")


def load_weather(first_day: date | None, last_day: date | None) -> pd.DataFrame:
    """slot_time, rain_mm (per hour) and temperature_c, oldest first."""
    fields = ["slot_time", "precipitation_mm", "rain_mm", "temperature_c"]
    # start a little earlier: the first reading may use weather from before midnight
    rows = get_db()["weather"].find(
        time_filter(first_day, last_day, start_earlier=WEATHER_TOLERANCE),
        {"_id": 0, **dict.fromkeys(fields, 1)},
    )
    weather = pd.DataFrame(list(rows), columns=fields)
    # all precipitation, showers included; plain rain only where that is missing
    total = pd.to_numeric(weather["precipitation_mm"], errors="coerce")
    rain_only = pd.to_numeric(weather["rain_mm"], errors="coerce")
    weather["rain_mm"] = total.fillna(rain_only) * CURRENT_PRECIP_TO_HOURLY
    weather["temperature_c"] = weather["temperature_c"].astype(float)
    weather["slot_time"] = to_utc_times(weather["slot_time"])
    weather = weather[["slot_time", "rain_mm", "temperature_c"]]
    return weather.sort_values("slot_time", kind="stable")


def time_filter(
    first_day: date | None,
    last_day: date | None,
    start_earlier: timedelta = timedelta(0),
) -> dict:
    """The MongoDB filter for "from first_day to last_day". No days given: everything."""
    limits = {}
    if first_day:
        limits["$gte"] = local_midnight_utc(first_day) - start_earlier
    if last_day:
        limits["$lt"] = local_midnight_utc(last_day + timedelta(days=1))
    return {"slot_time": limits} if limits else {}


def local_midnight_utc(local_date: date) -> datetime:
    """The UTC moment at which an Indian calendar day starts (18:30 UTC the day before)."""
    start = datetime.combine(local_date, time(0, 0), tzinfo=ZoneInfo(settings.timezone))
    return start.astimezone(UTC)


def full_days(data: pd.DataFrame) -> list[date]:
    """The Indian dates that have at least half their 48 half hours, oldest first."""
    if data.empty:
        return []
    slots_per_day = data.groupby("local_date")["slot_time"].nunique()
    return sorted(slots_per_day[slots_per_day >= MIN_SLOTS_FOR_A_DAY].index)


def days_with_data(data: pd.DataFrame, since: date | None = None) -> int:
    """How many full days there are (from `since` on, if given)."""
    return len([day for day in full_days(data) if since is None or day >= since])
