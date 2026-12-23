"""
slow_times.py: the hours of a day that were often slow at a junction on earlier days
of the same kind (weekday, Saturday, Sunday or holiday).

Who calls this:  services/hints.py (one of the notes under a forecast).
Why it exists:   a forecast is an average. A road that is jammed on three evenings out
                 of seven averages out to "Moderate", so the forecast alone misses about
                 half of the slow half hours. Counting the earlier days says what the
                 average hides, in words anyone can check: "3 of the last 7 weekdays".
"""

from datetime import date, timedelta
from functools import lru_cache

import numpy as np
import pandas as pd

from app.config import settings
from app.db import get_db
from app.levels import ratio_to_level
from app.ml.baseline import day_types
from app.ml.dataset import READINGS, local_midnight_utc
from app.services import days
from app.timeutil import to_local_times

HISTORY_DAYS = 28  # like the baseline: recent weeks only
MIN_DAYS = 3  # fewer days of the same kind: say nothing
SLOW_SHARE = 1 / 3  # of the readings around that half hour, on days of the same kind
SLOW_LEVELS = ("high", "heavy")  # "Slow" and "Jammed" on the website
FROM_HOUR, TO_HOUR = 7, 23  # nights are left out: hardly anyone plans around them
MIN_SHARE_OF_DAYS = 1 / 2  # slow on fewer of the days: not "often"
MAX_WINDOWS = 2  # a morning and an evening
SLOTS_PER_DAY = 24 * 60 // settings.collect_interval_min


@lru_cache(maxsize=256)
def slow_slots_by_day(hotspot_id: str, today: date) -> pd.DataFrame:
    """One row per earlier IST day, one column per half hour: 1 slow, 0 not, NaN no reading.

    Only complete days before `today`, so the answer stays the same all day and is
    kept in memory: a junction is read from the database once a day.
    """
    cursor = get_db()[READINGS].find(
        {
            "hotspot_id": hotspot_id,
            "slot_time": {
                "$gte": local_midnight_utc(today - timedelta(days=HISTORY_DAYS)),
                "$lt": local_midnight_utc(today),
            },
        },
        {"_id": 0, "slot_time": 1, "congestion_ratio": 1},
    )
    rows = pd.DataFrame(list(cursor), columns=["slot_time", "congestion_ratio"])
    if rows.empty:
        return pd.DataFrame(columns=range(SLOTS_PER_DAY), dtype=float)
    local = to_local_times(rows["slot_time"])
    rows["day"] = local.dt.date
    rows["slot"] = (
        local.dt.hour * 60 + local.dt.minute
    ) // settings.collect_interval_min
    rows["slow"] = [
        float(ratio_to_level(ratio) in SLOW_LEVELS)
        for ratio in rows["congestion_ratio"]
    ]
    table = rows.pivot_table(index="day", columns="slot", values="slow", aggfunc="max")
    return table.reindex(columns=range(SLOTS_PER_DAY))


def kind_of_day(local_date: date) -> str:
    """'weekday', 'saturday' or 'sunday_or_holiday', the same split as the baseline."""
    return str(
        day_types([local_date.weekday()], [int(days.is_public_holiday(local_date))])[0]
    )


def slow_share_around(table: pd.DataFrame, slot: int) -> float:
    """How often it was slow in this half hour or the ones next to it, 0..1."""
    around = table[[slot - 1, slot, slot + 1]].to_numpy(dtype=float)
    around = around[~np.isnan(around)]  # half hours without a reading don't count
    return float(around.mean()) if around.size else 0.0


def slow_windows(hotspot_id: str, local_date: date, today: date) -> list[dict]:
    """Up to 2 windows of the day that were often slow on earlier days of the same kind.

    Each is {"first_slot", "slots_long", "slow_days", "days"}, in time order.
    """
    table = slow_slots_by_day(hotspot_id, today)
    kind = kind_of_day(local_date)
    table = table[[kind_of_day(day) == kind for day in table.index]]
    if len(table) < MIN_DAYS:
        return []

    # 1. Find the often slow half hours, and join neighbours into windows.
    first, last = FROM_HOUR * SLOTS_PER_DAY // 24, TO_HOUR * SLOTS_PER_DAY // 24
    shares = {slot: slow_share_around(table, slot) for slot in range(first, last)}
    runs: list[list[int]] = []
    for slot, share in shares.items():
        if share < SLOW_SHARE:
            continue
        if runs and runs[-1][-1] == slot - 1:
            runs[-1].append(slot)
        else:
            runs.append([slot])
    runs.sort(key=lambda run: -sum(shares[slot] for slot in run))  # the slowest first

    # 2. Keep a window only if at least half of the days were slow somewhere inside it.
    windows = []
    for run in runs:
        inside = table[run]
        measured = int(inside.notna().any(axis=1).sum())
        slow_days = int((inside == 1).any(axis=1).sum())
        if measured >= MIN_DAYS and slow_days >= MIN_SHARE_OF_DAYS * measured:
            windows.append(
                {
                    "first_slot": run[0],
                    "slots_long": len(run),
                    "slow_days": slow_days,
                    "days": measured,
                }
            )
    return sorted(windows[:MAX_WINDOWS], key=lambda window: window["first_slot"])
