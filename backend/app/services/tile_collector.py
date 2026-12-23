"""
tile_collector.py: measures every junction with traffic tiles and saves one document
per junction and slot to `tile_readings`, which is what the website shows.

Who calls this:  scripts/collect_once.py, after the per-point collection is saved
Why it exists:   tiles see the jam at the junction itself, which TomTom's per-point
                 answers average away over a road of many km.
                 The road pieces are stored too, so another score can be tried later
                 without collecting again.

One run: download the map tiles (one tile covers many junctions) -> for each junction,
find the roads within 250 m -> work out one ratio from them -> save it.
"""

import logging
from datetime import UTC, datetime

from app.db import get_db
from app.hotspots import load_hotspots
from app.levels import ratio_to_level
from app.services import flow_tiles
from app.services.tomtom import TomTomError

logger = logging.getLogger(__name__)

MAX_FAILED_TILES = 3  # then TomTom is probably down: stop trying


def load_junctions() -> list[dict]:
    """Every junction we measure: all 40 shown on the website."""
    return load_hotspots()


def fetch_tiles(junctions: list[dict]) -> tuple[dict, list[str]]:
    """Download every tile the junctions need, once each. Returns (tiles, errors)."""
    needed = set()
    for junction in junctions:
        needed |= flow_tiles.tiles_around(junction["lat"], junction["lon"])
    tiles, errors = {}, []
    for tile in sorted(needed):
        if len(errors) == MAX_FAILED_TILES:
            break
        try:
            tiles[tile] = flow_tiles.fetch_tile(tile)
        except TomTomError as error:
            errors.append(str(error))
            logger.warning("%s", error)
    return tiles, errors


def score_roads(roads: list[dict]) -> dict | None:
    """The fields worked out from the roads; None only when no main roads exist.

    When every main road inside 250 m is closed (e.g. a procession), the junction
    is recorded as heavy (0.0) rather than dropped as a gap.
    """
    if not roads:
        return None
    ratio = flow_tiles.travel_time_ratio(roads)
    if ratio is None:
        return {"congestion_ratio": 0.0, "level": "heavy", "slowest_ratio": 0.0}
    return {
        "congestion_ratio": ratio,
        "level": ratio_to_level(ratio),
        "slowest_ratio": flow_tiles.slowest_quarter_ratio(roads),
    }


def make_tile_reading(junction: dict, slot_time: datetime, roads: list[dict]) -> dict:
    """One document for `tile_readings`. `roads` must be non-empty."""
    scores = score_roads(roads)
    if scores is None:
        raise ValueError(f"{junction['id']}: no main road found")
    return {
        "hotspot_id": junction["id"],
        "slot_time": slot_time,
        "fetched_at": datetime.now(UTC),
        **scores,
        "roads": roads,
        "source": "tomtom-tiles",
    }


def run_tile_collection(slot_time: datetime) -> dict:
    """Measure every junction for this slot and save it. Returns a run summary."""
    junctions = load_junctions()
    tiles, errors = fetch_tiles(junctions)
    database = get_db()
    saved = 0
    for junction in junctions:
        needed = flow_tiles.tiles_around(junction["lat"], junction["lon"])
        if not needed <= tiles.keys():
            continue  # a tile is missing: half a junction would give a wrong score
        roads = flow_tiles.roads_near(junction["lat"], junction["lon"], tiles)
        if not roads:
            errors.append(f"{junction['id']}: no main road found")
            continue
        reading = make_tile_reading(junction, slot_time, roads)
        # upsert = insert, or overwrite if this junction already has a reading for this
        # half hour. So running twice never saves anything twice.
        database["tile_readings"].update_one(
            {"hotspot_id": junction["id"], "slot_time": slot_time},
            {"$set": reading},
            upsert=True,
        )
        saved += 1
    summary = {
        "slot_time": slot_time,
        "finished_at": datetime.now(UTC),
        "junctions_ok": saved,
        "junctions_total": len(junctions),
        "tiles_fetched": len(tiles),
        "errors": errors,
    }
    database["tile_runs"].insert_one(dict(summary))
    return summary
