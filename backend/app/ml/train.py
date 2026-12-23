"""
train.py: trains the four models and tests them fairly against each other.

Who calls this:  scripts/train_models.py (by hand, and the nightly workflow).
Why it exists:   the honest answer to "does machine learning beat a simple average?".

The whole experiment is train_and_compare(), in four steps:
    1. put the rows in time order and set the newest days apart as test windows
    2. choose each model's best settings, using only the days before the first window
    3. window by window: learn from the days before it, predict it, measure the error
    4. average the errors over the windows and compare every model with the baseline
Which model then wins is decided in champion.py.
"""

import logging
from datetime import date, timedelta

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.model_selection import GridSearchCV
from sklearn.pipeline import Pipeline

from app.ml.baseline import HISTORY_DAYS, BaselineModel
from app.ml.evaluate import compute_metrics
from app.ml.features import CATEGORICAL_FEATURES, NUMERIC_FEATURES, build_features
from app.ml.models import make_candidates, predict
from app.ml.splits import make_date_splits, make_windows, window_masks

logger = logging.getLogger(__name__)


def train_and_compare(
    data: pd.DataFrame,
    quick: bool = False,
    test_from: date | None = None,
    numeric: list[str] = NUMERIC_FEATURES,
) -> dict:
    """Train the 4 models and test them, window by window, on days they never saw.

    Returns everything the experiment produced; `results` holds the scores.
    `numeric` picks the number inputs of the ML models (scripts/compare_inputs.py
    tries other sets); the baseline only ever uses junction, kind of day and time.
    """
    # Step 1: time order, and the newest days set apart for testing
    data = data.sort_values("slot_time", kind="stable").reset_index(drop=True)
    windows = make_windows(data, test_from)
    features, target = build_features(data), data["congestion_ratio"]

    # Step 2: choose the settings without looking at any test day
    is_early, _ = window_masks(data, windows[0])
    tuned, best_settings = tune(
        features[is_early],
        target[is_early],
        data.loc[is_early, "local_date"],
        quick,
        numeric,
    )

    # Step 3: walk forward through the windows
    names = ["baseline", *tuned]
    scores: dict[str, list[dict]] = {name: [] for name in names}
    fitted: dict[str, list[object]] = {name: [] for name in names}
    predicted = {name: np.full(len(data), np.nan) for name in names}
    for window in windows:
        is_train, is_test = window_masks(data, window)
        # the baseline forgets old days, exactly as the one on the website does
        is_recent = data["local_date"] >= window[0] - timedelta(days=HISTORY_DAYS)
        for name in names:
            if name == "baseline":
                model, learn = BaselineModel(), is_train & is_recent
            else:
                model, learn = clone(tuned[name]), is_train
            model.fit(features[learn], target[learn])
            guesses = predict(model, features[is_test])

            fitted[name].append(model)
            predicted[name][is_test.to_numpy()] = guesses
            scores[name].append(
                {
                    "from": window[0].isoformat(),
                    "to": window[-1].isoformat(),
                    **compute_metrics(target[is_test].to_numpy(), guesses),
                }
            )

    # Step 4: average over the windows, and compare with the baseline
    results = {name: summarize(scores[name]) for name in names}
    for name, settings in best_settings.items():
        results[name]["best_params"] = settings
        logger.info("%s: %s", name, results[name])
    add_vs_baseline(results)

    return {
        "results": results,  # per model: its scores
        "windows": windows,  # the days of each test window
        "tuned": tuned,  # per ML model: untrained, with its best settings
        "fitted": fitted,  # per model: one trained copy per window
        "predicted": predicted,  # per model: its guess for every row in a window
        "inputs": CATEGORICAL_FEATURES + list(numeric),
        "data": data,
        "features": features,
        "train_days": int(data.loc[is_early, "local_date"].nunique()),
        "test_days": sum(len(window) for window in windows),
        "test_from": windows[0][0],
    }


def tune(
    features: pd.DataFrame,
    target: pd.Series,
    local_dates: pd.Series,
    quick: bool,
    numeric: list[str],
) -> tuple[dict[str, Pipeline], dict[str, dict]]:
    """Try every combination of settings and keep the one with the lowest average error.

    Returns (untrained model with its best settings, the settings), both by model name.
    """
    splits = make_date_splits(local_dates)
    tuned, best_settings = {}, {}
    for name, (pipeline, settings_to_try) in make_candidates(quick, numeric).items():
        search = GridSearchCV(
            pipeline,
            settings_to_try,
            cv=splits,
            scoring="neg_mean_absolute_error",  # minus the error, so higher is better
            n_jobs=-1,
        )
        search.fit(features, target)
        tuned[name] = clone(search.best_estimator_)  # clone = same settings, untrained
        best_settings[name] = dict(search.best_params_)
    return tuned, best_settings


def summarize(per_window: list[dict]) -> dict:
    """Average of each score over the windows, and how much the error moves between them."""

    def average(field: str) -> float:
        return round(float(np.mean([window[field] for window in per_window])), 4)

    errors = [window["mae_ratio"] for window in per_window]
    spread = float(np.std(errors, ddof=1)) if len(errors) > 1 else 0.0
    return {
        "mae_ratio": average("mae_ratio"),
        "mae_ratio_std": round(spread, 4),
        "level_accuracy": average("level_accuracy"),
        "macro_f1": average("macro_f1"),
        "per_window": per_window,
    }


def add_vs_baseline(results: dict) -> None:
    """Add to each model: how many percent lower its error is than the baseline's
    (minus = higher), and in how many windows its error was lower."""
    baseline = results["baseline"]
    for name, model in results.items():
        improvement = 0.0
        if baseline["mae_ratio"] > 0:
            saved = baseline["mae_ratio"] - model["mae_ratio"]
            improvement = saved / baseline["mae_ratio"] * 100
        model["vs_baseline_pct"] = round(float(improvement), 1)
        if name != "baseline":
            pairs = zip(model["per_window"], baseline["per_window"], strict=True)
            model["windows_beaten"] = sum(
                mine["mae_ratio"] < theirs["mae_ratio"] for mine, theirs in pairs
            )


def score_on_windows(model: object, run: dict) -> dict:
    """Score a model trained earlier (the current champion) on the same windows of this run."""
    per_window = []
    for window in run["windows"]:
        _, is_test = window_masks(run["data"], window)
        truth = run["data"].loc[is_test, "congestion_ratio"].to_numpy()
        per_window.append(
            compute_metrics(truth, predict(model, run["features"][is_test]))
        )
    return summarize(per_window)
