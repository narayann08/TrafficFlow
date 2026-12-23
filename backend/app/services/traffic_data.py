"""
traffic_data.py: reads tile readings and weather from MongoDB and prepares them for the API.

Who calls this:  routers/traffic.py, routers/hotspots.py, routers/health.py
Why it exists:   freshness, worst-first sorting, IST conversion and weekly averages
                 live in this ONE tested place, so the website stays a thin display
                 layer. It only reads MongoDB and never calls TomTom.
"""

import threading
from datetime import UTC, datetime, timedelta

import pandas as pd

from app.config import settings
from app.db import get_db
from app.hotspots import load_hotspots
from app.levels import ratio_to_level
from app.ml.dataset import MIN_SLOTS_FOR_A_DAY, local_midnight_utc
from app.services.days import special_day_name
from app.timeutil import minutes_since, to_local_hhmm, today_local

FRESHNESS_SLOTS = 2  # tolerate this many missed slots ...
FRESHNESS_EXTRA_MIN = 15  # ... plus this much delay (GitHub Actions can start late)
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
_cache_lock = threading.Lock()
_days_cache: dict = {"key": None, "value": 0}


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
    hotspots = load_hotspots()
    latest_by_id = get_latest_readings([hotspot["id"] for hotspot in hotspots])
    live_hotspots = []
    for hotspot in hotspots:
        latest = latest_by_id.get(hotspot["id"])
        if latest is None:
            continue  # no data yet: nothing to show for this junction
        info = {key: hotspot[key] for key in ("id", "name", "name_gu", "area", "lat", "lon")}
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
    out too: a holiday Monday is not a usual Monday (the same rule as build_city_day).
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
    # group by IST, not UTC: the morning rush must land on 09:00, not 03:30
    local_time = pd.to_datetime(data["slot_time"], utc=True).dt.tz_convert(
        settings.timezone
    )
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


def _collection_cache_key() -> tuple:
    """Changes whenever a new reading arrives, the IST day turns, or tests swap DB."""
    collection = get_db()[READINGS]
    newest = collection.find_one(sort=[("slot_time", -1)], projection={"slot_time": 1})
    return (
        id(collection.database),
        today_local(),
        newest["slot_time"] if newest else None,
        collection.estimated_document_count(),
    )


def count_days_collected() -> int:
    """Complete IST days with data: before today, with at least half their slots.

    Cached until a new reading arrives or the IST date changes, because /api/health
    is polled every minute. Uses the same rule as ml/dataset.py, so "14 of 14 days"
    means the models can really be trained.
    """
    key = _collection_cache_key()
    with _cache_lock:
        if _days_cache["key"] == key:
            return _days_cache["value"]
    # distinct() returns each slot once (48 a day), not every reading (1,920 a day)
    slot_times = get_db()[READINGS].distinct("slot_time")
    if not slot_times:
        count = 0
    else:
        local_time = pd.to_datetime(pd.Series(slot_times), utc=True).dt.tz_convert(
            settings.timezone
        )
        slots_per_day = local_time.dt.date.value_counts()
        complete = slots_per_day[
            (slots_per_day.index < today_local())
            & (slots_per_day >= MIN_SLOTS_FOR_A_DAY)
        ]
        count = len(complete)
    with _cache_lock:
        _days_cache.update(key=key, value=count)
    return count


def get_data_status() -> dict:
    """How fresh and how complete the collected data is (the `data` block of /api/health)."""
    collection = get_db()[READINGS]
    newest = collection.find_one(
        {}, {"_id": 0, "slot_time": 1}, sort=[("slot_time", -1)]
    )
    last_slot_time = newest["slot_time"] if newest else None
    minutes = minutes_since(last_slot_time) if newest else None
    # the junctions of one slot are saved seconds apart: the last one, like /live
    last_saved = collection.find_one(
        {"slot_time": last_slot_time},
        {"_id": 0, "fetched_at": 1},
        sort=[("fetched_at", -1)],
    )
    return {
        "last_slot_time": last_slot_time,
        "last_fetched_at": last_saved["fetched_at"] if last_saved else None,
        "minutes_since_last_reading": minutes,
        "is_fresh": minutes is not None and minutes <= freshness_limit_min(),
        "days_collected": count_days_collected(),
        "min_training_days": settings.min_training_days,
        "active_hotspots": len(load_hotspots()),
    }


CITY_DAY_WEEKS = 4  # the usual comes from up to this many earlier same weekdays
# get_city_day's last answer and what it was built from: it only changes when a
# reading arrives (every 30 min), but each open page asks every minute
_city_day_cache: dict = {"key": None, "value": None}


def city_slot_averages(since: datetime) -> pd.DataFrame:
    """City average per half-hour slot since `since`: one row per slot_time (avg, junctions).

    Averaged inside MongoDB, so ~1,300 rows come back for 4 weeks instead of ~50,000 readings.
    Slots where fewer than half the junctions were read are left out: their average
    would lean on whichever junctions happened to answer.
    """
    rows = list(
        get_db()[READINGS].aggregate(
            [
                {"$match": {"slot_time": {"$gte": since}}},
                {
                    "$group": {
                        "_id": "$slot_time",
                        "average_ratio": {"$avg": "$congestion_ratio"},
                        "junctions": {"$sum": 1},
                    }
                },
            ]
        )
    )
    if not rows:
        return pd.DataFrame()
    data = pd.DataFrame(rows).rename(columns={"_id": "slot_time"})
    data = data[data["junctions"] * 2 >= len(load_hotspots())].copy()
    if data.empty:
        return data
    data["local"] = pd.to_datetime(data["slot_time"], utc=True).dt.tz_convert(
        settings.timezone
    )
    return data.sort_values("slot_time")


def get_city_day() -> dict:
    """Today's city average per half hour so far, and the usual for this weekday.

    Kept until a new reading arrives: the answer depends only on the readings and
    the date, and working it out reads 4 weeks of them.
    """
    key = _collection_cache_key()
    with _cache_lock:
        if _city_day_cache["key"] == key:
            return _city_day_cache["value"]
    value = build_city_day()
    with _cache_lock:
        _city_day_cache.update(key=key, value=value)
    return value


def build_city_day() -> dict:
    """Works out get_city_day's answer.

    The usual is the mean, per half hour, over the earlier same weekdays in the last
    4 weeks (today excluded), so "busier than usual" compares like with like.
    Holidays and local event days are left out of it: a holiday Monday is not a
    usual Monday. `special_day` names today when it is one of them.
    """
    today = today_local()
    special_day = special_day_name(today)
    data = city_slot_averages(
        datetime.now(UTC) - timedelta(weeks=CITY_DAY_WEEKS, days=1)
    )
    if data.empty:
        return {
            "date": today.isoformat(),
            "day_of_week": today.weekday(),
            "special_day": special_day,
            "usual_days": 0,
            "today": [],
            "usual": [],
        }
    dates = data["local"].dt.date

    today_rows = data[dates == today]
    is_ordinary = dates.map(lambda day: special_day_name(day) is None)
    earlier = data[
        (dates < today)
        & (data["local"].dt.day_of_week == today.weekday())
        & is_ordinary
    ]

    usual: list[dict] = []
    if len(earlier):
        earlier = earlier.assign(local_time=earlier["local"].dt.strftime("%H:%M"))
        grouped = (
            earlier.groupby("local_time")["average_ratio"]
            .agg(average_ratio="mean", days="count")
            .reset_index()
        )
        usual = [
            {
                "local_time": row.local_time,
                "average_ratio": round(float(row.average_ratio), 3),
                "level": ratio_to_level(row.average_ratio),
                "days": int(row.days),
            }
            for row in grouped.itertuples()
        ]

    return {
        "date": today.isoformat(),
        "day_of_week": today.weekday(),
        "special_day": special_day,
        "usual_days": int(earlier["local"].dt.date.nunique()) if len(earlier) else 0,
        "today": [
            {
                "slot_time": row.slot_time,
                "local_time": to_local_hhmm(row.slot_time),
                "average_ratio": round(float(row.average_ratio), 3),
                "level": ratio_to_level(row.average_ratio),
                "junctions": int(row.junctions),
            }
            for row in today_rows.itertuples()
        ],
        "usual": usual,
    }
