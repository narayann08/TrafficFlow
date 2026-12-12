"""
hotspots.py: loads the list of junctions we monitor from data/hotspots.json.

Why a file and not the database: the list changes rarely and should be reviewed in git.
"""

import json
from functools import lru_cache
from pathlib import Path

from app.errors import ApiError

HOTSPOTS_FILE = Path(__file__).resolve().parent.parent / "data" / "hotspots.json"


@lru_cache  # read the file once, then remember it
def _all_hotspots() -> tuple[dict, ...]:
    with open(HOTSPOTS_FILE, encoding="utf-8") as file:
        return tuple(json.load(file))


def load_hotspots(active_only: bool = True) -> list[dict]:
    """All hotspots (or only the active ones) as plain dicts."""
    return [h for h in _all_hotspots() if h["active"] or not active_only]


def get_hotspot(hotspot_id: str) -> dict | None:
    """One hotspot by id, or None if it doesn't exist."""
    for hotspot in _all_hotspots():
        if hotspot["id"] == hotspot_id:
            return hotspot
    return None


def require_hotspot(hotspot_id: str) -> dict:
    """Return the active hotspot or stop with a 404 HOTSPOT_NOT_FOUND error."""
    hotspot = get_hotspot(hotspot_id)
    if hotspot is None or not hotspot["active"]:
        raise ApiError(404, "HOTSPOT_NOT_FOUND", f"No hotspot with id '{hotspot_id}'.")
    return hotspot
