"""
evaluate.py: the numbers we report for a model on a set of days.

Who calls this:  ml/train.py (comparison table, champion choice).
Why it exists:   every model is scored by the same code, so the comparison is fair.
                 Tile readings have no km/h, so errors are in "share of free-flow speed".
"""

import numpy as np
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score

from app.levels import ratio_to_level

LEVEL_ORDER = ["low", "normal", "high", "heavy"]


def to_levels(ratios: np.ndarray) -> list[str]:
    """Levels for an array of ratios (the real level comes from the ratio only)."""
    return [ratio_to_level(float(ratio)) for ratio in ratios]


def compute_metrics(true_ratio: np.ndarray, predicted_ratio: np.ndarray) -> dict:
    """Average error of the ratio, share of slots with the right level, and macro-F1.

    Macro-F1 averages over the levels that occur (really or predicted). A level that
    never happened and was never predicted, like "heavy" on a quiet test day, was
    not got wrong, so it must not count as an F1 of 0.
    """
    true_ratio = np.asarray(true_ratio, dtype=float)
    predicted_ratio = np.clip(np.asarray(predicted_ratio, dtype=float), 0.0, 1.0)
    true_levels, predicted_levels = to_levels(true_ratio), to_levels(predicted_ratio)
    occurring = [
        level
        for level in LEVEL_ORDER
        if level in true_levels or level in predicted_levels
    ]
    return {
        "mae_ratio": round(float(np.mean(np.abs(true_ratio - predicted_ratio))), 4),
        "level_accuracy": round(
            float(accuracy_score(true_levels, predicted_levels)), 4
        ),
        "macro_f1": round(
            float(
                f1_score(
                    true_levels,
                    predicted_levels,
                    labels=occurring,
                    average="macro",
                    zero_division=0,
                )
            ),
            4,
        ),
    }


def level_confusion_matrix(
    true_ratio: np.ndarray, predicted_ratio: np.ndarray
) -> list[list[int]]:
    """Rows = real level, columns = predicted level, both in LEVEL_ORDER."""
    predicted_ratio = np.clip(np.asarray(predicted_ratio, dtype=float), 0.0, 1.0)
    matrix = confusion_matrix(
        to_levels(np.asarray(true_ratio, dtype=float)),
        to_levels(predicted_ratio),
        labels=LEVEL_ORDER,
    )
    return matrix.tolist()
