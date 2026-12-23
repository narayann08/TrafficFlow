"""trips.py: how long a route of junctions takes, from the forecasts at each of them.

A leg between two junctions is its road distance (data/road_distances.json) at
Ahmedabad's empty-road speed, made longer by how slow both ends are when you pass
them. The route's percentage comes from the same sum, so it always agrees with the
minutes: 50% means twice the empty-road time.
"""

import json
from functools import lru_cache

from app.config import settings
from app.hotspots import DATA_DIR

DISTANCES_FILE = DATA_DIR / "road_distances.json"
# TomTom's Traffic Index for Ahmedabad (city) in 2025: 10 km took 31 min 55 s in the
# morning rush, 62.8% longer than on empty roads, and 34 min 41 s in the evening,
# 77% longer. Both give 19.6 minutes for 10 km of empty road.
EMPTY_ROAD_KMH = 30.6
MIN_RATIO = 0.05  # matches flow_tiles.MIN_RATIO, so a standstill takes finite time


@lru_cache
def _distances() -> tuple[dict[str, int], list[list[float]]]:
    with open(DISTANCES_FILE, encoding="utf-8") as file:
        data = json.load(file)
    return {name: index for index, name in enumerate(data["junctions"])}, data["km"]


def road_km(from_id: str, to_id: str) -> float:
    """The road distance between two junctions."""
    index, km = _distances()
    return km[index[from_id]][index[to_id]]


def empty_minutes(km: float) -> float:
    """How long this distance takes on empty roads."""
    return km / EMPTY_ROAD_KMH * 60


def ratio_after(slots: list[dict], index: int, minutes: float) -> float:
    """The forecast `minutes` after slot `index`, between the two slots around it.

    Past the last slot of the day it keeps the last value."""
    position = index + minutes / settings.collect_interval_min
    low = min(int(position), len(slots) - 1)
    high = min(low + 1, len(slots) - 1)
    share = position - int(position) if low < len(slots) - 1 else 0.0
    return (1 - share) * slots[low]["predicted_ratio"] + share * slots[high][
        "predicted_ratio"
    ]


def drive(
    legs: list[float], forecasts: list[list[dict]], index: int
) -> tuple[list[float], float]:
    """Leave in slot `index`: the minutes until each junction, and the route's ratio.

    `legs` are the empty-road minutes between the junctions; `forecasts` holds each
    junction's slots, in route order. One junction has no trip, only its own ratio.
    """
    ratio = ratio_after(forecasts[0], index, 0)
    minutes = [0.0]
    for leg, slots in zip(legs, forecasts[1:], strict=True):
        slowness = 1 / max(ratio, MIN_RATIO)
        # when you get there depends on how slow it is there: guess, then look
        there = ratio_after(slots, index, minutes[-1] + leg * slowness)
        minutes.append(
            minutes[-1] + leg * (slowness + 1 / max(there, MIN_RATIO)) / 2
        )
        ratio = there
    if minutes[-1] == 0:
        return minutes, ratio
    return minutes, min(sum(legs) / minutes[-1], 1.0)
