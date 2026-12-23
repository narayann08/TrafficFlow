"""
features.py: turns "this junction at this time" into the inputs of the models.
The ONLY place where inputs are computed.

Who calls this:  ml/train.py (training) and services/predictor.py (live forecasts).
Why it exists:   training and forecasting must build inputs in exactly the same way,
                 or the model sees different numbers live than it learned from.
                 Only things known in advance are used. The current traffic is not:
                 for a forecast of next Tuesday nobody has it yet.

Example: Paldi, Monday 14 Dec 2026, 9:00 am becomes
    hotspot_id=paldi-cross-roads  hour=9  minute_of_day=540  day_of_week=0
    is_weekend=0  is_holiday=0  special_day_type=none  rain_mm=0.0  is_raining=0

Temperature is computed but NOT a model input (decided 20 Dec 2026 with
scripts/compare_inputs.py): 99% of its changes are just the time of day, so it adds
nothing the clock doesn't, while training sees the measured value and forecasts the
predicted one. Rain stays: it is known in advance and can matter, but there has been
no rain in the data yet, so its effect is still untested (re-run compare_inputs).
"""

import numpy as np
import pandas as pd

from app.services import days
from app.timeutil import MINUTES_PER_DAY, to_local_times

DEFAULT_TEMPERATURE_C = 28.0  # used when no weather is known for a slot
RAIN_THRESHOLD_MM = 0.5  # this much rain or more counts as "raining"
CATEGORICAL_FEATURES = ["hotspot_id", "special_day_type"]
NUMERIC_FEATURES = [  # the number inputs the ML models use
    "hour",
    "minute_of_day",
    "time_sin",
    "time_cos",
    "day_of_week",
    "day_sin",
    "day_cos",
    "is_weekend",
    "is_holiday",
    "rain_mm",
    "is_raining",
]
FEATURES = CATEGORICAL_FEATURES + NUMERIC_FEATURES  # every model input
NOT_USED = ["temperature_c"]  # computed for comparisons only (see above)
ALL_FEATURES = FEATURES + NOT_USED  # the columns build_features() returns


def build_features(rows: pd.DataFrame) -> pd.DataFrame:
    """Turn raw rows into model inputs (ALL_FEATURES; the models pick FEATURES).

    `rows` needs: hotspot_id, slot_time (UTC, timezone-aware), rain_mm, temperature_c.
    Missing weather gets safe defaults (no rain, 28 °C).
    """
    local_time = to_local_times(rows["slot_time"])
    local_date = local_time.dt.date
    features = pd.DataFrame(index=rows.index)

    # Where
    features["hotspot_id"] = rows["hotspot_id"].astype(str)

    # What time. As a plain number, 23:30 and 00:00 look far apart (1410 and 0). On a
    # circle, like a clock face, they are neighbours: that is what sin and cos give.
    features["hour"] = local_time.dt.hour
    features["minute_of_day"] = local_time.dt.hour * 60 + local_time.dt.minute
    angle = 2 * np.pi * features["minute_of_day"] / MINUTES_PER_DAY
    features["time_sin"] = np.sin(angle)
    features["time_cos"] = np.cos(angle)

    # What kind of day. Sunday (6) and Monday (0) are neighbours too, so the same trick.
    features["day_of_week"] = local_time.dt.day_of_week
    day_angle = 2 * np.pi * features["day_of_week"] / 7
    features["day_sin"] = np.sin(day_angle)
    features["day_cos"] = np.cos(day_angle)
    features["is_weekend"] = (features["day_of_week"] >= 5).astype(int)
    features["is_holiday"] = local_date.map(days.is_public_holiday).astype(int)
    features["special_day_type"] = local_date.map(days.special_day_type).astype(str)

    # What weather. Unknown weather gets a harmless guess: dry and 28 °C.
    rain = pd.to_numeric(rows["rain_mm"], errors="coerce")
    temperature = pd.to_numeric(rows["temperature_c"], errors="coerce")
    features["rain_mm"] = rain.fillna(0.0).astype(float)
    features["temperature_c"] = temperature.fillna(DEFAULT_TEMPERATURE_C).astype(float)
    features["is_raining"] = (features["rain_mm"] >= RAIN_THRESHOLD_MM).astype(int)
    return features[ALL_FEATURES]
