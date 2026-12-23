"""
baseline.py: the "what usually happens" model that every real model must beat.

Who calls this:  ml/train.py (as one of the four models), services/predictor.py
                 (the forecast before an ML model exists, its hints, and the
                 comparison guess).
Why it exists:   if machine learning can't beat a simple average, it isn't adding value.

Example: "Paldi on a weekday at 9:00 am" is forecast as the average of every weekday
9:00 am reading at Paldi so far.

The saved champion in the database is stored under this class's name and fields
(pickle): renaming or moving them would make that file unreadable.
"""

import numpy as np
import pandas as pd

SLOT_MINUTES = 30
HISTORY_DAYS = 28  # it averages the newest 28 days, so it follows a change in traffic

# Where a prediction came from, most specific first (see BaselineModel.sources).
SAME_DAY_TYPE = "same_day_type"  # this junction, this half hour, this kind of day
ANY_DAY = "any_day"  # this junction, this half hour, any kind of day
JUNCTION = "junction"  # this junction, any time
EVERYWHERE = "everywhere"  # never seen this junction: the average of all readings


def day_types(day_of_week: np.ndarray, is_holiday: np.ndarray) -> np.ndarray:
    """'weekday', 'saturday' or 'sunday_or_holiday' for each row (0 = Monday)."""
    day_of_week, is_holiday = np.asarray(day_of_week), np.asarray(is_holiday)
    return np.where(
        (day_of_week == 6) | (is_holiday == 1),
        "sunday_or_holiday",
        np.where(day_of_week == 5, "saturday", "weekday"),
    )


class BaselineModel:
    """Predicts the average ratio seen before at the same junction, day type and time slot.

    Day types: weekday, saturday, sunday_or_holiday. No machine learning.
    When that combination was never seen (say, Sunday mornings in the first week),
    it falls back step by step: the same half hour on any day, then the junction's
    average, then the average of everything.
    """

    def fit(self, features: pd.DataFrame, target: pd.Series) -> "BaselineModel":
        """Learn = work out the averages and remember them in lookup tables."""
        keys = self._keys(features)
        values = pd.Series(np.asarray(target, dtype=float), index=features.index)
        by_day_type = values.groupby(
            [keys["hotspot_id"], keys["day_type"], keys["slot"]]
        )
        self.table = by_day_type.mean().to_dict()
        # one reading per junction and slot per day, so the count is the number of days
        self.days_seen = by_day_type.size().to_dict()
        self.slot_average = (
            values.groupby([keys["hotspot_id"], keys["slot"]]).mean().to_dict()
        )
        self.hotspot_average = values.groupby(keys["hotspot_id"]).mean().to_dict()
        self.overall_average = float(values.mean())
        return self

    def _lookup(self, features: pd.DataFrame) -> list[tuple[float, str, int]]:
        """(prediction, where it came from, days of the same type behind it) per row.

        Tries the most specific average first and falls back until one exists.
        """
        keys = self._keys(features)
        answers = []
        for hotspot, day_type, slot in zip(
            keys["hotspot_id"], keys["day_type"], keys["slot"], strict=True
        ):
            key = (hotspot, day_type, slot)
            if key in self.table:
                answers.append((self.table[key], SAME_DAY_TYPE, self.days_seen[key]))
            elif (hotspot, slot) in self.slot_average:
                answers.append((self.slot_average[(hotspot, slot)], ANY_DAY, 0))
            elif hotspot in self.hotspot_average:
                answers.append((self.hotspot_average[hotspot], JUNCTION, 0))
            else:
                answers.append((self.overall_average, EVERYWHERE, 0))
        return answers

    def predict(self, features: pd.DataFrame) -> np.ndarray:
        """Predict = look the average up."""
        return np.array([value for value, _, _ in self._lookup(features)], dtype=float)

    def sources(self, features: pd.DataFrame) -> list[str]:
        """Which step of the fallback answered each row (SAME_DAY_TYPE ... EVERYWHERE)."""
        return [source for _, source, _ in self._lookup(features)]

    def days_behind(self, features: pd.DataFrame) -> list[int]:
        """How many days of the same type each prediction averages (0 = it fell back)."""
        return [days for _, _, days in self._lookup(features)]

    @staticmethod
    def _keys(features: pd.DataFrame) -> pd.DataFrame:
        """Junction, day type and 30-minute slot number for every row."""
        return pd.DataFrame(
            {
                "hotspot_id": features["hotspot_id"].to_numpy(),
                "day_type": day_types(features["day_of_week"], features["is_holiday"]),
                "slot": (features["minute_of_day"] // SLOT_MINUTES).to_numpy(),
            },
            index=features.index,
        )
