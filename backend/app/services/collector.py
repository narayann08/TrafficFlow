"""
collector.py: starts ONE data collection: saves the weather and a log of the run, and,
only when COLLECT_POINT_READINGS is on, the old per-point readings of 10 junctions.
What the website shows is saved right after this by tile_collector.py.

Who calls this:  scripts/collect_once.py (GitHub Actions, every 30 min)
                 routers/admin.py (POST /api/admin/collect, fallback)
Why it exists:   the ML models need a long, clean history of real readings.
"""

import logging
from datetime import UTC, datetime

from pymongo.database import Database

from app.config import settings
from app.db import get_db
from app.hotspots import load_point_hotspots
from app.levels import congestion_ratio, ratio_to_level
from app.services import flow_tiles, tomtom, weather

logger = logging.getLogger(__name__)


def round_down_to_slot(moment: datetime, interval_min: int) -> datetime:
    """Round a time down to the start of its slot. Example: 10:43 (30-min slots) -> 10:30."""
    minute = (moment.minute // interval_min) * interval_min
    return moment.replace(minute=minute, second=0, microsecond=0)


def make_reading(hotspot_id: str, slot_time: datetime, flow: dict) -> dict:
    """Combine TomTom's answer with our computed ratio and level into one document."""
    ratio = congestion_ratio(flow["current_speed_kmph"], flow["free_flow_speed_kmph"])
    # Fields are picked one by one, so extras like segment_coordinates are not stored.
    return {
        "hotspot_id": hotspot_id,
        "slot_time": slot_time,
        "fetched_at": datetime.now(UTC),
        "current_speed_kmph": flow["current_speed_kmph"],
        "free_flow_speed_kmph": flow["free_flow_speed_kmph"],
        "current_travel_time_s": flow["current_travel_time_s"],
        "free_flow_travel_time_s": flow["free_flow_travel_time_s"],
        "confidence": flow["confidence"],
        "road_closure": flow["road_closure"],
        "frc": flow["frc"],
        "congestion_ratio": ratio,
        "level": ratio_to_level(ratio, flow["road_closure"]),
        "source": "tomtom",
    }


def is_closed_here(hotspot: dict, flow: dict) -> bool:
    """Is the road closed AT the junction? TomTom's flag covers a road up to 12 km long."""
    if not flow["road_closure"]:
        return False
    try:
        return flow_tiles.closure_is_nearby(hotspot["lat"], hotspot["lon"])
    except tomtom.TomTomError as error:
        logger.warning("Closure check for %s failed: %s", hotspot["id"], error)
        return True  # can't check, so believe TomTom


def save_hotspots(database: Database, slot_time: datetime) -> tuple[int, list[dict]]:
    """Fetch and upsert one reading per active hotspot. Returns (hotspot count, errors)."""
    hotspots = load_point_hotspots(active_only=True)
    errors = []
    for hotspot in hotspots:
        try:
            flow = tomtom.fetch_flow(hotspot["lat"], hotspot["lon"])
            flow["road_closure"] = is_closed_here(hotspot, flow)
            reading = make_reading(hotspot["id"], slot_time, flow)
            # Upsert = insert, or overwrite if this hotspot+slot already exists (no duplicates).
            database["readings"].update_one(
                {"hotspot_id": hotspot["id"], "slot_time": slot_time},
                {"$set": reading},
                upsert=True,
            )
        except Exception as error:  # noqa: BLE001 - one bad hotspot must not stop the others
            errors.append({"hotspot_id": hotspot["id"], "error": str(error)})
            logger.warning("Hotspot %s failed: %s", hotspot["id"], error)
    return len(hotspots), errors


def save_weather(database: Database, slot_time: datetime) -> bool:
    """Fetch the current weather and upsert it for this slot. True if it worked."""
    try:
        document = weather.fetch_current_weather()
        document.update(
            slot_time=slot_time,
            fetched_at=datetime.now(UTC),
            source="open-meteo",
        )
        database["weather"].update_one(
            {"slot_time": slot_time}, {"$set": document}, upsert=True
        )
        return True
    except Exception as error:  # noqa: BLE001 - weather is nice to have; readings still count
        logger.warning("Weather failed: %s", error)
        return False


def run_collection(trigger: str) -> dict:
    """Collect the weather (and point readings, if on) for this slot. Returns a run summary."""
    started_at = datetime.now(UTC)
    slot_time = round_down_to_slot(started_at, settings.collect_interval_min)
    database = get_db()
    tomtom.reset_request_count()  # count only this run's requests (retries included)

    hotspot_count, errors = 0, []
    if settings.collect_point_readings:
        hotspot_count, errors = save_hotspots(database, slot_time)
    weather_ok = save_weather(database, slot_time)

    finished_at = datetime.now(UTC)
    summary = {
        "started_at": started_at,
        "finished_at": finished_at,
        "duration_s": round((finished_at - started_at).total_seconds(), 1),
        "slot_time": slot_time,
        "trigger": trigger,
        "hotspots_ok": hotspot_count - len(errors),
        "hotspots_failed": len(errors),
        "errors": errors,
        "tomtom_requests": tomtom.request_count(),
        "weather_ok": weather_ok,
    }
    # insert a copy: insert_one adds an _id we don't want to return
    database["collection_runs"].insert_one(dict(summary))
    logger.info("Collection run saved for slot %s", slot_time.isoformat())
    return summary
