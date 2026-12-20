"""
hotspots.py: loads the junctions we monitor.

Two lists, because the two collectors cost different amounts of TomTom quota:
- data/tile_junctions.json: the 40 junctions measured with traffic tiles every 30 min.
  This is what the website, the API and the forecasts use.
- data/hotspots.json: the 10 junctions also measured with the per-point API
  (one request each per run). Kept for comparison; not shown on the website.

Why files and not the database: the lists change rarely and should be reviewed in git.
"""

import json
from functools import lru_cache
from pathlib import Path

from app.errors import ApiError

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
JUNCTIONS_FILE = DATA_DIR / "tile_junctions.json"
POINT_HOTSPOTS_FILE = DATA_DIR / "hotspots.json"


@lru_cache  # read each file once, then remember it
def _read(path: Path) -> tuple[dict, ...]:
    with open(path, encoding="utf-8") as file:
        return tuple(json.load(file))


def load_hotspots() -> list[dict]:
    """Every junction the website shows (the tile-measured ones), as plain dicts."""
    return list(_read(JUNCTIONS_FILE))


def load_point_hotspots(active_only: bool = True) -> list[dict]:
    """The junctions the per-point collector asks TomTom about."""
    return [h for h in _read(POINT_HOTSPOTS_FILE) if h["active"] or not active_only]


def get_hotspot(hotspot_id: str) -> dict | None:
    """One website junction by id, or None if it doesn't exist."""
    for hotspot in _read(JUNCTIONS_FILE):
        if hotspot["id"] == hotspot_id:
            return hotspot
    return None


def require_hotspot(hotspot_id: str) -> dict:
    """Return the junction or stop with a 404 HOTSPOT_NOT_FOUND error."""
    hotspot = get_hotspot(hotspot_id)
    if hotspot is None:
        raise ApiError(404, "HOTSPOT_NOT_FOUND", f"No hotspot with id '{hotspot_id}'.")
    return hotspot
