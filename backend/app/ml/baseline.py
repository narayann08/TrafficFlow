"""
baseline.py: the "what usually happens" model that every real model must beat.

Who calls this:  ml/train.py (as one of the four models), services/predictor.py
                 (the forecast before an ML model exists, and the comparison guess).
Why it exists:   if machine learning can't beat a simple average, it isn't adding value.
"""

import numpy as np
import pandas as pd

SLOT_MINUTES = 30


class BaselineModel:
    """Predicts the average ratio seen before at the same junction, day type and time slot.

    Day types: weekday, saturday, sunday_or_holiday. No machine learning.
    """

    def fit(self, features: pd.DataFrame, target: pd.Series) -> "BaselineModel":
        keys = self._keys(features)
        values = pd.Series(np.asarray(target, dtype=float), index=features.index)
        self.table = values.groupby(
            [keys["hotspot_id"], keys["day_type"], keys["slot"]]
        ).mean()
        self.table = self.table.to_dict()
        self.hotspot_average = values.groupby(keys["hotspot_id"]).mean().to_dict()
        self.overall_average = float(values.mean())
        return self

    def predict(self, features: pd.DataFrame) -> np.ndarray:
        keys = self._keys(features)
        predictions = []
        for hotspot, day_type, slot in zip(
            keys["hotspot_id"], keys["day_type"], keys["slot"], strict=True
        ):
            # Fall back step by step if this exact combination was never seen.
            fallback = self.hotspot_average.get(hotspot, self.overall_average)
            predictions.append(self.table.get((hotspot, day_type, slot), fallback))
        return np.array(predictions, dtype=float)

    @staticmethod
    def _keys(features: pd.DataFrame) -> pd.DataFrame:
        """Junction, day type and 30-minute slot number for every row."""
        day_of_week = features["day_of_week"].to_numpy()
        is_holiday = features["is_holiday"].to_numpy()
        day_type = np.where(
            (day_of_week == 6) | (is_holiday == 1),
            "sunday_or_holiday",
            np.where(day_of_week == 5, "saturday", "weekday"),
        )
        return pd.DataFrame(
            {
                "hotspot_id": features["hotspot_id"].to_numpy(),
                "day_type": day_type,
                "slot": (features["minute_of_day"] // SLOT_MINUTES).to_numpy(),
            },
            index=features.index,
        )
