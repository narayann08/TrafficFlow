"""
evaluate.py: the three scores we give a model, from the real and the predicted ratios.

Who calls this:  ml/train.py (comparison table), services/accuracy.py (daily check).
Why it exists:   every model is scored by the same code, so the comparison is fair.

    mae_ratio       average distance from the truth. 0.047 = off by 4.7 points on
                    average (80% predicted, 75.3% real). Lower is better.
    level_accuracy  how often the level (free flow, moderate, slow, jammed) was right.
    macro_f1        one score per level, averaged with equal weight, so ignoring the
                    rare jams costs as much as ignoring the common free roads.
"""

import numpy as np
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score

from app.levels import ratio_to_level

LEVEL_ORDER = ["low", "normal", "high", "heavy"]


def to_levels(ratios: np.ndarray) -> list[str]:
    """Levels for an array of ratios (the real level comes from the ratio only)."""
    return [ratio_to_level(float(ratio)) for ratio in ratios]


def compute_metrics(true_ratio: np.ndarray, predicted_ratio: np.ndarray) -> dict:
    """The three scores above.

    Macro-F1 leaves out a level that neither happened nor was predicted, like "heavy"
    on a quiet day: nothing was got wrong there, so it must not count as 0.
    """
    true_ratio = np.asarray(true_ratio, dtype=float)
    predicted_ratio = np.clip(np.asarray(predicted_ratio, dtype=float), 0.0, 1.0)
    true_levels, predicted_levels = to_levels(true_ratio), to_levels(predicted_ratio)
    occurring = [
        level
        for level in LEVEL_ORDER
        if level in true_levels or level in predicted_levels
    ]
    mean_absolute_error = np.mean(np.abs(true_ratio - predicted_ratio))
    level_accuracy = accuracy_score(true_levels, predicted_levels)
    macro_f1 = f1_score(
        true_levels,
        predicted_levels,
        labels=occurring,
        average="macro",
        zero_division=0,
    )
    return {
        "mae_ratio": round(float(mean_absolute_error), 4),
        "level_accuracy": round(float(level_accuracy), 4),
        "macro_f1": round(float(macro_f1), 4),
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
