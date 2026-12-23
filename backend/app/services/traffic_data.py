"""
traffic_data.py: reads what the collector saved and prepares it for the API: the live
list, a junction's history, its usual week, and how fresh the data is.

Who calls this:  routers/traffic.py, routers/hotspots.py, routers/health.py
Why it exists:   freshness, sorting, Indian time and averages live in this ONE tested
                 place, so the website only has to display them. It only reads MongoDB
                 and never calls TomTom, so visitors can't use up the TomTom quota.
"""

import threading
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from functools import wraps

import pandas as pd

from app.config import settings
from app.db import get_db
from app.hotspots import load_hotspots
from app.levels import ratio_to_level
from app.ml.dataset import MIN_SLOTS_FOR_A_DAY, local_midnight_utc
from app.services.days import special_day_name
from app.timeutil import minutes_since, to_local_hhmm, to_local_times, today_local

FRESHNESS_SLOTS = 2  # tolerate this many missed slots ...
FRESHNESS_EXTRA_MIN = 15  # ... plus this much delay (GitHub Actions can start late)
WEATHER_FIELDS = ("temperature_c", "rain_mm", "weather_code")
WEATHER_MAX_AGE = timedelta(hours=3)  # older weather is not "now" any more
READINGS = "tile_readings"  # saved by tile_collector.py; speeds are relative, no km/h
HISTORY_FIELDS = ("slot_time", "fetched_at", "congestion_ratio", "level")
LATEST_PROJECTION = {
    "_id": 0,
    "hotspot_id": 1,
    "slot_time": 1,
    "fetched_at": 1,
    "congestion_ratio": 1,
    "slowest_ratio": 1,
    "level": 1,
    "roads.closed": 1,
}


def freshness_limit_min() -> int:
    """Readings older than this many minutes count as stale (75 by default)."""
    return FRESHNESS_SLOTS * settings.collect_interval_min + FRESHNESS_EXTRA_MIN


def reading_to_latest(reading: dict) -> dict:
    """Turn a stored reading into the API's "latest" shape (adds local_time, road_closure, is_stale)."""
    return {
        "slot_time": reading["slot_time"],
        "local_time": to_local_hhmm(reading["slot_time"]),
        "fetched_at": reading["fetched_at"],
        "congestion_ratio": reading["congestion_ratio"],
        "slowest_ratio": reading["slowest_ratio"],
        "level": reading["level"],
        # a closed stretch is only a note: the level comes from the roads still open
        "road_closure": any(road.get("closed") for road in reading.get("roads", [])),
        "is_stale": minutes_since(reading["slot_time"]) > freshness_limit_min(),
    }


def get_latest_reading(hotspot_id: str) -> dict | None:
    """The newest reading of one hotspot in the API's "latest" shape, or None if it has none."""
    reading = get_db()[READINGS].find_one(
        {"hotspot_id": hotspot_id}, LATEST_PROJECTION, sort=[("slot_time", -1)]
    )
    return reading_to_latest(reading) if reading else None


def get_latest_readings(hotspot_ids: list[str]) -> dict[str, dict]:
    """The newest reading of each hotspot by id, in ONE database trip (Atlas is ~50 ms away)."""
    rows = get_db()[READINGS].aggregate(
        [
            {"$match": {"hotspot_id": {"$in": hotspot_ids}}},
            # same order as the (hotspot_id, slot_time) index read backwards, so
            # MongoDB jumps to each newest reading instead of scanning them all.
            # Any other stage in between (a date limit, a $project) loses that.
            {"$sort": {"hotspot_id": -1, "slot_time": -1}},
            {"$group": {"_id": "$hotspot_id", "reading": {"$first": "$$ROOT"}}},
        ]
    )
    return {row["_id"]: reading_to_latest(row["reading"]) for row in rows}


def get_latest_weather() -> dict | None:
    """The newest complete weather of the last 3 hours, trimmed to what the website shows."""
    return get_db()["weather"].find_one(
        {
            "slot_time": {"$gte": datetime.now(UTC) - WEATHER_MAX_AGE},
            **{field: {"$ne": None} for field in WEATHER_FIELDS},
        },
        {"_id": 0, **dict.fromkeys(WEATHER_FIELDS, 1)},
        sort=[("slot_time", -1)],
    )


def build_city_summary(live_hotspots: list[dict]) -> dict:
    """City name, average ratio of the NON-stale hotspots, and its level."""
    fresh_ratios = [h["congestion_ratio"] for h in live_hotspots if not h["is_stale"]]
    average = round(sum(fresh_ratios) / len(fresh_ratios), 3) if fresh_ratios else None
    return {
        "name": settings.city_name,
        "average_ratio": average,
        "level": ratio_to_level(average) if average is not None else None,
        "hotspots_reporting": len(fresh_ratios),
    }


def get_live_overview() -> dict:
    """Latest status of every active hotspot (worst first), city summary and weather."""
    hotspots = load_hotspots()
    latest_by_id = get_latest_readings([hotspot["id"] for hotspot in hotspots])
    live_hotspots = []
    for hotspot in hotspots:
        latest = latest_by_id.get(hotspot["id"])
        if latest is None:
            continue  # no data yet: nothing to show for this junction
        info = {
            key: hotspot[key] for key in ("id", "name", "name_gu", "area", "lat", "lon")
        }
        live_hotspots.append({**info, **latest})
    # the name is only a tie-breaker so the order is the same on every request
    live_hotspots.sort(key=lambda h: (h["congestion_ratio"], h["name"]))
    return {
        "updated_at": max((h["slot_time"] for h in live_hotspots), default=None),
        "fetched_at": max((h["fetched_at"] for h in live_hotspots), default=None),
        "city": build_city_summary(live_hotspots),
        "weather": get_latest_weather(),
        "hotspots": live_hotspots,
    }


def get_history(hotspot_id: str, hours: int) -> list[dict]:
    """Readings for one hotspot from the last `hours` hours, oldest first."""
    since = datetime.now(UTC) - timedelta(hours=hours)
    cursor = (
        get_db()[READINGS]
        .find(
            {"hotspot_id": hotspot_id, "slot_time": {"$gte": since}},
            {"_id": 0, **dict.fromkeys(HISTORY_FIELDS, 1)},
        )
        .sort("slot_time", 1)
    )
    return [{**r, "local_time": to_local_hhmm(r["slot_time"])} for r in cursor]


def build_pattern_cells(data: pd.DataFrame) -> list[dict]:
    """Average ratio per IST day-of-week and hour; data needs day_of_week, hour, congestion_ratio."""
    grouped = (
        data.groupby(["day_of_week", "hour"])["congestion_ratio"]
        .agg(average_ratio="mean", samples="count")
        .reset_index()
    )
    return [
        {
            "day_of_week": int(row.day_of_week),
            "hour": int(row.hour),
            "average_ratio": round(float(row.average_ratio), 3),
            "level": ratio_to_level(row.average_ratio),
            "samples": int(row.samples),
        }
        for row in grouped.itertuples()
    ]


def get_weekly_pattern(hotspot_id: str, weeks: int) -> dict:
    """Average congestion by IST day-of-week and hour over the `weeks` weeks before today.

    This is the junction's "usual". Today is left out, so the newest reading is never
    compared with a usual that contains it. Holidays and local event days are left
    out too: a holiday Monday is not a usual Monday (the same rule as in city_day.py).
    """
    today = today_local()
    rows = list(
        get_db()[READINGS].find(
            {
                "hotspot_id": hotspot_id,
                "slot_time": {
                    "$gte": local_midnight_utc(today - timedelta(weeks=weeks)),
                    "$lt": local_midnight_utc(today),
                },
            },
            {"_id": 0, "slot_time": 1, "congestion_ratio": 1},
        )
    )
    empty = {"hotspot_id": hotspot_id, "weeks": weeks, "days_covered": 0, "cells": []}
    if not rows:
        return empty

    data = pd.DataFrame(rows)
    # group by Indian time, not UTC: the morning rush must land on 09:00, not 03:30
    local_time = to_local_times(data["slot_time"])
    dates = local_time.dt.date
    special = {day for day in dates.unique() if special_day_name(day) is not None}
    ordinary = ~dates.isin(special)
    data, local_time = data[ordinary].copy(), local_time[ordinary]
    if data.empty:
        return empty
    data["day_of_week"] = local_time.dt.day_of_week
    data["hour"] = local_time.dt.hour
    return {
        "hotspot_id": hotspot_id,
        "weeks": weeks,
        "days_covered": int(local_time.dt.date.nunique()),
        "cells": build_pattern_cells(data),
    }


# --- How much and how fresh -----------------------------------------------------------


def newest_times() -> tuple[datetime | None, datetime | None]:
    """The newest half hour with readings, and when its last reading was really taken
    (the junctions of one half hour are saved seconds apart)."""
    readings = get_db()[READINGS]
    newest = readings.find_one({}, {"slot_time": 1}, sort=[("slot_time", -1)])
    if newest is None:
        return None, None
    slot_time = newest["slot_time"]
    last_saved = readings.find_one(
        {"slot_time": slot_time}, {"fetched_at": 1}, sort=[("fetched_at", -1)]
    )
    return slot_time, last_saved["fetched_at"]


def data_version() -> tuple:
    """Changes when a reading arrives or a new day starts (and between tests).

    A second run in the same half hour replaces readings: then only the time they were
    taken changes, not their number.
    """
    readings = get_db()[READINGS]
    return (
        id(readings.database),
        today_local(),
        *newest_times(),
        readings.estimated_document_count(),
    )


def keep_until_new_data(work_out: Callable) -> Callable:
    """Decorator: remember the function's answer until data_version() changes.

    Readings arrive every 30 minutes, but every open page asks every minute. This
    way the slow part runs once per new reading instead of once per question.
    """
    lock = threading.Lock()
    kept: dict = {"version": None, "answer": None}

    @wraps(work_out)
    def answer_from_memory() -> object:
        version = data_version()
        with lock:
            if kept["version"] == version:
                return kept["answer"]
        answer = work_out()
        with lock:
            kept.update(version=version, answer=answer)
        return answer

    return answer_from_memory


@keep_until_new_data
def count_days_collected() -> int:
    """Full days of data before today. The same rule as in ml/dataset.py, so "14 of 14
    days" on the website means the models can really be trained."""
    # distinct() returns each slot once (48 a day), not every reading (1,920 a day)
    slot_times = get_db()[READINGS].distinct("slot_time")
    if not slot_times:
        return 0
    slots_per_day = to_local_times(pd.Series(slot_times)).dt.date.value_counts()
    is_over = slots_per_day.index < today_local()
    return int((is_over & (slots_per_day >= MIN_SLOTS_FOR_A_DAY)).sum())


def get_data_status() -> dict:
    """How fresh and how complete the collected data is (the `data` block of /api/health)."""
    last_slot_time, last_fetched_at = newest_times()
    minutes = minutes_since(last_slot_time) if last_slot_time else None
    return {
        "last_slot_time": last_slot_time,
        "last_fetched_at": last_fetched_at,
        "minutes_since_last_reading": minutes,
        "is_fresh": minutes is not None and minutes <= freshness_limit_min(),
        "days_collected": count_days_collected(),
        "min_training_days": settings.min_training_days,
        "active_hotspots": len(load_hotspots()),
    }
