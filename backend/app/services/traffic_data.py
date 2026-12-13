"""
traffic_data.py: reads readings and weather from MongoDB and prepares them for the API.

Who calls this:  routers/traffic.py, routers/hotspots.py, routers/health.py
Why it exists:   freshness, worst-first sorting, IST conversion and weekly averages
                 live in this ONE tested place, so the website stays a thin display
                 layer. It only reads MongoDB and never calls TomTom.
"""

from datetime import UTC, datetime, timedelta

import pandas as pd

from app.config import settings
from app.db import get_db
from app.hotspots import load_hotspots
from app.levels import ratio_to_level
from app.timeutil import minutes_since, to_local_hhmm

FRESHNESS_SLOTS = 2  # tolerate this many missed slots ...
FRESHNESS_EXTRA_MIN = 15  # ... plus this much delay (GitHub Actions can start late)
HISTORY_FIELDS = (
    "slot_time",
    "congestion_ratio",
    "level",
    "current_speed_kmph",
    "free_flow_speed_kmph",
)


def freshness_limit_min() -> int:
    """Readings older than this many minutes count as stale (75 by default)."""
    return FRESHNESS_SLOTS * settings.collect_interval_min + FRESHNESS_EXTRA_MIN


def reading_to_latest(reading: dict) -> dict:
    """Turn a stored reading into the API's "latest" shape (adds local_time, delay_min, is_stale)."""
    delay_s = reading["current_travel_time_s"] - reading["free_flow_travel_time_s"]
    return {
        "slot_time": reading["slot_time"],
        "local_time": to_local_hhmm(reading["slot_time"]),
        "current_speed_kmph": reading["current_speed_kmph"],
        "free_flow_speed_kmph": reading["free_flow_speed_kmph"],
        "congestion_ratio": reading["congestion_ratio"],
        "level": reading["level"],
        "delay_min": round(delay_s / 60, 1),
        "confidence": reading["confidence"],
        "road_closure": reading["road_closure"],
        "is_stale": minutes_since(reading["slot_time"]) > freshness_limit_min(),
    }


def get_latest_reading(hotspot_id: str) -> dict | None:
    """The newest reading of one hotspot in the API's "latest" shape, or None if it has none."""
    reading = get_db()["readings"].find_one(
        {"hotspot_id": hotspot_id}, {"_id": 0}, sort=[("slot_time", -1)]
    )
    return reading_to_latest(reading) if reading else None


def get_latest_readings(hotspot_ids: list[str]) -> dict[str, dict]:
    """The newest reading of each hotspot by id, in ONE database trip (Atlas is ~50 ms away)."""
    rows = get_db()["readings"].aggregate(
        [
            {"$match": {"hotspot_id": {"$in": hotspot_ids}}},
            # same order as the (hotspot_id, slot_time) index read backwards, so
            # MongoDB jumps to each newest reading instead of scanning them all
            {"$sort": {"hotspot_id": -1, "slot_time": -1}},
            {"$group": {"_id": "$hotspot_id", "reading": {"$first": "$$ROOT"}}},
        ]
    )
    return {row["_id"]: reading_to_latest(row["reading"]) for row in rows}


def get_latest_weather() -> dict | None:
    """The newest weather document, trimmed to what the website shows."""
    return get_db()["weather"].find_one(
        {},
        {"_id": 0, "temperature_c": 1, "rain_mm": 1, "weather_code": 1},
        sort=[("slot_time", -1)],
    )


def build_city_summary(live_hotspots: list[dict]) -> dict:
    """City name, average ratio of the NON-stale hotspots, and its level."""
    fresh_ratios = [h["congestion_ratio"] for h in live_hotspots if not h["is_stale"]]
    average = round(sum(fresh_ratios) / len(fresh_ratios), 2) if fresh_ratios else None
    return {
        "name": settings.city_name,
        "average_ratio": average,
        "level": ratio_to_level(average) if average is not None else None,
        "hotspots_reporting": len(fresh_ratios),
    }


def get_live_overview() -> dict:
    """Latest status of every active hotspot (worst first), city summary and weather."""
    hotspots = load_hotspots(active_only=True)
    latest_by_id = get_latest_readings([hotspot["id"] for hotspot in hotspots])
    live_hotspots = []
    for hotspot in hotspots:
        latest = latest_by_id.get(hotspot["id"])
        if latest is None:
            continue  # no data yet: nothing to show for this junction
        info = {key: hotspot[key] for key in ("id", "name", "area", "lat", "lon")}
        live_hotspots.append({**info, **latest})
    # the name is only a tie-breaker so the order is the same on every request
    live_hotspots.sort(key=lambda h: (h["congestion_ratio"], h["name"]))
    return {
        "updated_at": max((h["slot_time"] for h in live_hotspots), default=None),
        "city": build_city_summary(live_hotspots),
        "weather": get_latest_weather(),
        "hotspots": live_hotspots,
    }


def get_history(hotspot_id: str, hours: int) -> list[dict]:
    """Readings for one hotspot from the last `hours` hours, oldest first."""
    since = datetime.now(UTC) - timedelta(hours=hours)
    cursor = (
        get_db()["readings"]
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
    """Average congestion by IST day-of-week and hour over the last `weeks` weeks."""
    since = datetime.now(UTC) - timedelta(weeks=weeks)
    rows = list(
        get_db()["readings"].find(
            {"hotspot_id": hotspot_id, "slot_time": {"$gte": since}},
            {"_id": 0, "slot_time": 1, "congestion_ratio": 1},
        )
    )
    if not rows:
        return {
            "hotspot_id": hotspot_id,
            "weeks": weeks,
            "days_covered": 0,
            "cells": [],
        }

    data = pd.DataFrame(rows)
    # group by IST, not UTC: the morning rush must land on 09:00, not 03:30
    local_time = pd.to_datetime(data["slot_time"], utc=True).dt.tz_convert(
        settings.timezone
    )
    data["day_of_week"] = local_time.dt.day_of_week
    data["hour"] = local_time.dt.hour
    return {
        "hotspot_id": hotspot_id,
        "weeks": weeks,
        "days_covered": int(local_time.dt.date.nunique()),
        "cells": build_pattern_cells(data),
    }


def count_days_collected() -> int:
    """Number of distinct IST dates that have readings."""
    # distinct() returns each slot once (48 a day), not every reading (480 a day)
    slot_times = get_db()["readings"].distinct("slot_time")
    if not slot_times:
        return 0
    local_time = pd.to_datetime(pd.Series(slot_times), utc=True).dt.tz_convert(
        settings.timezone
    )
    return int(local_time.dt.date.nunique())


def get_data_status() -> dict:
    """How fresh and how complete the collected data is (the `data` block of /api/health)."""
    newest = get_db()["readings"].find_one(
        {}, {"_id": 0, "slot_time": 1}, sort=[("slot_time", -1)]
    )
    last_slot_time = newest["slot_time"] if newest else None
    minutes = minutes_since(last_slot_time) if newest else None
    return {
        "last_slot_time": last_slot_time,
        "minutes_since_last_reading": minutes,
        "is_fresh": minutes is not None and minutes <= freshness_limit_min(),
        "days_collected": count_days_collected(),
        "min_training_days": settings.min_training_days,
        "active_hotspots": len(load_hotspots(active_only=True)),
    }
