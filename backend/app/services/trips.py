"""
trips.py: the trip planner. How long a route of 1 to 3 junctions takes, and the best
half hour to leave.

Who calls this:  routers/forecast.py (GET /api/forecast/best-time)
Why it exists:   the best time to pass each junction is not the best time to leave: you
                 reach the second junction later, when its traffic is different.

The road between two junctions takes its distance at the empty-road speed, made longer
by how slow both ends are when you pass them. Example: 10 km takes 19.6 minutes when
empty, and 39 minutes when both ends are at 50%.
"""

import json
from datetime import date
from functools import lru_cache
from itertools import accumulate, pairwise

from app.config import settings
from app.hotspots import DATA_DIR
from app.levels import ratio_to_level
from app.services import predictor

DISTANCES_FILE = DATA_DIR / "road_distances.json"
# TomTom's Traffic Index for Ahmedabad (city) in 2025: 10 km took 31 min 55 s in the
# morning rush, 62.8% longer than on empty roads, and 34 min 41 s in the evening,
# 77% longer. Both give 19.6 minutes for 10 km of empty road.
EMPTY_ROAD_KMH = 30.6
MIN_RATIO = 0.05  # matches flow_tiles.MIN_RATIO, so a standstill takes finite time


def best_time(hotspot_ids: list[str], local_date: date, start: str, end: str) -> dict:
    """The freest and the busiest half hour to leave between `start` and `end` ("HH:MM").

    Tries every half hour in between and ranks them.
    """
    forecasts = [predictor.forecast_day(h, local_date)["slots"] for h in hotspot_ids]
    km = [road_km(a, b) for a, b in pairwise(hotspot_ids)]
    legs = [empty_minutes(leg) for leg in km]
    options = []
    for index, slot in enumerate(forecasts[0]):
        if not start <= slot["local_time"] < end:  # "HH:MM" texts compare correctly
            continue
        minutes, ratio = drive(legs, forecasts, index)
        options.append(
            {
                "local_time": slot["local_time"],
                "average_ratio": round(ratio, 3),
                "level": ratio_to_level(ratio),
                "arrival_minutes": [round(m) for m in minutes],
            }
        )
    # freest first; equal ones stay in time order
    ranked = sorted(options, key=lambda option: option["average_ratio"], reverse=True)
    return {
        "date": local_date.isoformat(),
        "hotspots": hotspot_ids,
        "distance_km": round(sum(km), 1),
        "empty_minutes": [round(m, 1) for m in accumulate(legs, initial=0.0)],
        **predictor.status(),
        "options": ranked,
        "best": ranked[0],
        "worst": ranked[-1],
    }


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
        slow_here = 1 / max(ratio, MIN_RATIO)  # ratio 0.5 -> 2 = twice as long
        # The traffic at the next junction depends on when we get there. So guess the
        # arrival from the traffic here, then read the next junction's forecast then.
        guessed_arrival = minutes[-1] + leg * slow_here
        ratio = ratio_after(slots, index, guessed_arrival)
        slow_there = 1 / max(ratio, MIN_RATIO)
        minutes.append(minutes[-1] + leg * (slow_here + slow_there) / 2)
    if minutes[-1] == 0:
        return minutes, ratio
    return minutes, min(sum(legs) / minutes[-1], 1.0)


def ratio_after(slots: list[dict], index: int, minutes: float) -> float:
    """The forecast `minutes` after slot `index`, between the two slots around it.

    Past the last slot of the day it keeps the last value."""
    last = len(slots) - 1
    position = min(index + minutes / settings.collect_interval_min, last)
    before = int(position)
    after = min(before + 1, last)
    share = position - before  # 0.5 = halfway from one slot to the next
    return (1 - share) * slots[before]["predicted_ratio"] + share * slots[after][
        "predicted_ratio"
    ]


@lru_cache
def _distances() -> tuple[dict[str, int], list[list[float]]]:
    """The saved distance table: junction id -> its row, and the kilometres."""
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
