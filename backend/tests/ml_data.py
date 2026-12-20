"""
ml_data.py: synthetic readings for the ML tests (no real TomTom data in tests).

Why it exists: training needs many days of data with a clear pattern; this makes
one in milliseconds: free roads at night, a dip at 09:00 and 18:00 on weekdays.
"""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd

IST = ZoneInfo("Asia/Kolkata")
HOTSPOTS = ["paldi-cross-roads", "iskcon-cross-roads"]


def daily_ratio(minute_of_day: int, weekday: bool, hotspot_index: int) -> float:
    """A smooth day: near 1.0 at night, lower in the weekday morning and evening peaks."""
    dip = 0.0
    for peak in (9 * 60, 18 * 60):
        dip += 0.35 * np.exp(-(((minute_of_day - peak) / 75) ** 2))
    if not weekday:
        dip *= 0.4
    return float(np.clip(0.97 - dip - 0.08 * hotspot_index, 0.0, 1.0))


def make_rows(first_day: date, n_days: int, noise: float = 0.02) -> pd.DataFrame:
    """Rows like dataset.load_training_data() returns, 48 slots per day per hotspot."""
    random = np.random.default_rng(7)
    rows = []
    for day_number in range(n_days):
        day = first_day + timedelta(days=day_number)
        for slot in range(48):
            local = datetime.combine(day, time(slot // 2, 30 * (slot % 2)), tzinfo=IST)
            for index, hotspot in enumerate(HOTSPOTS):
                ratio = daily_ratio(slot * 30, day.weekday() < 5, index)
                rows.append(
                    {
                        "hotspot_id": hotspot,
                        "slot_time": pd.Timestamp(local).tz_convert("UTC"),
                        "local_date": day,
                        "congestion_ratio": float(
                            np.clip(ratio + random.normal(0, noise), 0, 1)
                        ),
                        "rain_mm": 0.0,
                        "temperature_c": 25.0,
                    }
                )
    return (
        pd.DataFrame(rows)
        .sort_values("slot_time", kind="stable")
        .reset_index(drop=True)
    )
