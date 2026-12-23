"""
champion.py: decides which model wins a comparison, and writes its report (the "card").

Who calls this:  scripts/train_models.py, after train.train_and_compare().
Why it exists:   a complicated model has to earn its place. The rule:
                 a machine learning model wins only if its average error is at least 5%
                 lower than the baseline's AND it beat the baseline in more than half
                 of the test windows. One lucky day is not enough. When no model
                 manages that, the baseline (the plain average) is the champion.
"""

import io
import logging
from datetime import UTC, datetime

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.base import clone
from sklearn.inspection import permutation_importance

from app.levels import LEVEL_THRESHOLDS
from app.ml.baseline import BaselineModel, day_types
from app.ml.dataset import days_with_data, full_days
from app.ml.evaluate import level_confusion_matrix
from app.ml.features import build_features
from app.ml.model_store import JOBLIB_COMPRESS
from app.ml.models import ML_MODELS, predict
from app.ml.splits import window_masks
from app.services import days

logger = logging.getLogger(__name__)

MIN_IMPROVEMENT_PCT = 5.0  # an ML model must beat the baseline by this much
MAX_MODEL_MB = 50  # Render's free server has 512 MB of memory
TOP_FEATURES = 10


# --- The rule ---------------------------------------------------------------------


def clearly_beats_baseline(metrics: dict) -> bool:
    """At least 5% less error on average, and better in more than half of the windows."""
    windows = len(metrics["per_window"])
    return (
        metrics["vs_baseline_pct"] >= MIN_IMPROVEMENT_PCT
        and metrics["windows_beaten"] > windows / 2
    )


def models_that_qualify(results: dict) -> list[str]:
    """The ML models that clearly beat the baseline, lowest error first (often none)."""
    good = [
        name
        for name in ML_MODELS
        if name in results and clearly_beats_baseline(results[name])
    ]
    return sorted(good, key=lambda name: results[name]["mae_ratio"])


def choose_champion(results: dict) -> str:
    """The best model that qualifies, or else 'baseline'."""
    qualified = models_that_qualify(results)
    return qualified[0] if qualified else "baseline"


def pick_and_refit(run: dict, data: pd.DataFrame) -> tuple[str, object]:
    """The winner's name, and the winner trained again on ALL days, ready to save.

    A model whose file is over 50 MB is skipped: the server could not load it.
    """
    for name in models_that_qualify(run["results"]):
        model = refit_on_all(name, run, data)
        size = model_size_mb(model)
        if size <= MAX_MODEL_MB:
            return name, model
        logger.warning(
            "%s is %.0f MB (limit %d MB); trying the next model.",
            name,
            size,
            MAX_MODEL_MB,
        )
    return "baseline", refit_on_all("baseline", run, data)


def refit_on_all(name: str, run: dict, data: pd.DataFrame) -> object:
    """Train the chosen model once more on every day. The test is over, so the test
    days, which are the newest ones, should be learned from too."""
    model = BaselineModel() if name == "baseline" else clone(run["tuned"][name])
    return model.fit(build_features(data), data["congestion_ratio"])


def model_size_mb(model: object) -> float:
    """Size of the saved (compressed) file in MB."""
    buffer = io.BytesIO()
    joblib.dump(model, buffer, compress=JOBLIB_COMPRESS)
    return len(buffer.getvalue()) / 1e6


# --- The report (model card) --------------------------------------------------------


def negative_mae(model: object, features: pd.DataFrame, target: pd.Series) -> float:
    """Minus the average error, so that higher is better, for any of the four models."""
    return -float(np.mean(np.abs(np.asarray(target) - predict(model, features))))


def feature_importance(name: str, run: dict) -> list[dict]:
    """Which inputs the model relies on: shuffle one input and see how much worse it gets.

    Called permutation importance. Measured on test days, averaged over the windows.
    """
    per_window = []
    for model, window in zip(run["fitted"][name], run["windows"], strict=True):
        _, is_test = window_masks(run["data"], window)
        shuffled = permutation_importance(
            model,
            run["features"][is_test],
            run["data"].loc[is_test, "congestion_ratio"],
            scoring=negative_mae,
            n_repeats=5,
            random_state=42,
        )
        per_window.append(shuffled.importances_mean)
    average = pd.Series(np.mean(per_window, axis=0), index=run["features"].columns)
    # columns the model is not given (temperature) are left out: they always score 0
    used = average[[column for column in average.index if column in run["inputs"]]]
    ranked = used.sort_values(ascending=False, kind="stable")
    return [
        {"feature": feature, "importance": round(float(value), 4)}
        for feature, value in ranked.head(TOP_FEATURES).items()
    ]


def full_days_by_type(data: pd.DataFrame) -> dict[str, int]:
    """Full days of data per kind of day, e.g. {'weekday': 5, 'saturday': 1, ...}."""
    complete = full_days(data)
    types = day_types(
        [day.weekday() for day in complete],
        [int(days.is_public_holiday(day)) for day in complete],
    )
    return {
        day_type: int((types == day_type).sum())
        for day_type in ("weekday", "saturday", "sunday_or_holiday")
    }


def build_card(name: str, run: dict, data: pd.DataFrame, notes: str = "") -> dict:
    """Everything worth knowing about the winner: its data, scores and inputs.

    Saved next to the model and shown on the "How it works" page.
    """
    results = run["results"]
    # every test day together; each guess comes from a model that never saw that day
    was_tested = ~np.isnan(run["predicted"][name])
    return {
        "model_name": name,
        "created_at": datetime.now(UTC),
        "is_champion": False,
        "target": "tile congestion ratio (travel time when empty / now)",
        "training_data": {
            "from": min(data["local_date"]).isoformat(),
            "to": max(data["local_date"]).isoformat(),
            "days": days_with_data(data),
            "days_by_type": full_days_by_type(data),
            "train_days": run["train_days"],  # before the first window
            "test_days": run["test_days"],
            "test_from": run["test_from"].isoformat(),
            "test_windows": len(run["windows"]),
            "rows": len(data),
            "hotspots": int(data["hotspot_id"].nunique()),
        },
        "features": run["inputs"],
        "level_thresholds": {level: minimum for minimum, level in LEVEL_THRESHOLDS},
        "comparison": [
            {"name": model_name, **metrics} for model_name, metrics in results.items()
        ],
        "best_params": results[name].get("best_params", {}),
        "feature_importance": feature_importance(name, run),
        "confusion_matrix": level_confusion_matrix(
            run["data"].loc[was_tested, "congestion_ratio"].to_numpy(),
            run["predicted"][name][was_tested],
        ),
        "library_versions": {
            "scikit-learn": sklearn.__version__,
            "pandas": pd.__version__,
            "numpy": np.__version__,
        },
        "notes": notes,
    }
