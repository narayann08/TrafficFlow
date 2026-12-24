"""
point_collector.py: the project's FIRST way of measuring traffic. Switched off since
23 Dec 2026 (COLLECT_POINT_READINGS=false); nothing on the website uses it.

It asked TomTom for the speed at 10 single points. Each answer averages a road of 3 to
12 km, so a jam right at the junction disappeared in the average. tile_collector.py
replaced it. Kept only so that scripts/compare_methods.py can compare the two again.
"""

import logging
from datetime import UTC, datetime

from pymongo.database import Database

from app.hotspots import load_point_hotspots
from app.levels import congestion_ratio, ratio_to_level
from app.services import flow_tiles, tomtom

logger = logging.getLogger(__name__)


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
            # Only the type, unless it is TomTom's: a MongoDB message contains the cluster
            # address, and the logs are public.
            is_safe = isinstance(error, tomtom.TomTomError)
            reason = str(error) if is_safe else type(error).__name__
            errors.append({"hotspot_id": hotspot["id"], "error": reason})
            logger.warning("Hotspot %s failed: %s", hotspot["id"], reason)
    return len(hotspots), errors
