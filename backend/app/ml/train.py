"""
train.py: trains the four models, compares them fairly and picks the champion.

Who calls this:  scripts/train_models.py (by hand, and the daily/weekly workflow).
Why it exists:   the honest answer to "does machine learning beat a simple average?".
Rules (docs/reference/ml-design.md):
  - every model is tested on several consecutive windows of the newest days
    ("walk forward"): each window's models learn only from the days before it;
    rows are never shuffled;
  - settings are tuned once, with TimeSeriesSplit, on the days before the first
    window, so tuning never sees a test day;
  - an ML model is champion only if it beats the baseline by at least 5% on
    average AND in more than half of the windows. One lucky window is not enough.
"""

import io
import logging
from datetime import UTC, date, datetime

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.inspection import permutation_importance
from sklearn.model_selection import GridSearchCV
from sklearn.neighbors import KNeighborsRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder, StandardScaler

from app.levels import LEVEL_THRESHOLDS
from app.ml.baseline import BaselineModel, day_types
from app.ml.dataset import MIN_SLOTS_FOR_A_DAY, days_with_data
from app.ml.evaluate import compute_metrics, level_confusion_matrix
from app.ml.features import (
    CATEGORICAL_FEATURES,
    NUMERIC_FEATURES,
    build_features,
)
from app.ml.model_store import JOBLIB_COMPRESS
from app.services import days

logger = logging.getLogger(__name__)

ML_MODELS = ["knn", "random_forest", "gradient_boosting"]
MODEL_LABELS = {
    "baseline": "Baseline (historical average)",
    "knn": "KNN",
    "random_forest": "Random Forest",
    "gradient_boosting": "Gradient Boosting",
}
MIN_IMPROVEMENT_PCT = 5.0  # an ML model must beat the baseline by this much
MAX_WINDOWS = 5  # test windows at most
MIN_TRAIN_DAYS = 4  # even the first window learns from at least this many days
DATA_DAYS_PER_TEST_DAY = 15  # keeps test at ~20-33% instead of 50% at 20+ days
MAX_MODEL_MB = 50  # Render's free server has 512 MB of memory
TOP_FEATURES = 10
SPECIAL_DAY_TYPES = ["none", "festival", "match", "procession", "other"]
# KNN uses Euclidean distance: drop raw linear time/day columns that duplicate the
# cyclical sin/cos pairs so time-of-day does not overpower hotspot identity.
KNN_DROPPED_REDUNDANT = {"hour", "minute_of_day", "day_of_week"}


def make_windows(data: pd.DataFrame, test_from: date | None = None) -> list[list[date]]:
    """Consecutive test windows (lists of IST days), oldest first, ending at the newest day.

    Partial days (< MIN_SLOTS_FOR_A_DAY) are excluded when enough complete days exist
    so a 2-slot outage day never gets equal weight to a full day.
    Without test_from: up to 5 windows at the end, each 1 day long per 15 days of
    data, leaving at least 4 days to learn from. With test_from (weekly retrain):
    exactly the days from test_from on, cut into up to 5 consecutive windows.
    """
    slots_per_day = data.groupby("local_date")["slot_time"].nunique()
    complete_days = sorted(slots_per_day[slots_per_day >= MIN_SLOTS_FOR_A_DAY].index)
    all_days = (
        complete_days
        if len(complete_days) >= MIN_TRAIN_DAYS + 1
        else sorted(data["local_date"].unique())
    )
    if test_from is not None:
        test_days = [day for day in all_days if day >= test_from]
        if not test_days or test_days[0] == all_days[0]:
            raise ValueError("Need days before and after test_from to compare models.")
        count = min(MAX_WINDOWS, len(test_days))
        return [list(chunk) for chunk in np.array_split(np.array(test_days), count)]

    window_length = max(1, len(all_days) // DATA_DAYS_PER_TEST_DAY)
    count = min(MAX_WINDOWS, (len(all_days) - MIN_TRAIN_DAYS) // window_length)
    if count < 1:
        raise ValueError(
            f"Need at least {MIN_TRAIN_DAYS + 1} days to compare models "
            f"({len(all_days)} so far)."
        )
    test_days = all_days[-count * window_length :]
    return [
        test_days[i : i + window_length]
        for i in range(0, len(test_days), window_length)
    ]


def make_date_splits(
    local_dates: pd.Series, n_splits: int = 3
) -> list[tuple[np.ndarray, np.ndarray]]:
    """Expanding-window CV splits grouped strictly by IST calendar day.

    Row-based TimeSeriesSplit cuts across the 40 junctions of a single timestamp;
    grouping by date ensures validation folds contain only unseen days.
    """
    unique_days = sorted(local_dates.unique())
    actual_splits = min(n_splits, len(unique_days) - 1)
    if actual_splits < 1:
        raise ValueError("Need at least 2 distinct days for date-grouped CV.")
    val_size = max(1, len(unique_days) // (actual_splits + 1))
    splits = []
    for fold in range(actual_splits):
        val_start = len(unique_days) - (actual_splits - fold) * val_size
        val_end = val_start + val_size
        train_days = set(unique_days[:val_start])
        val_days = set(unique_days[val_start:val_end])
        train_idx = np.flatnonzero(local_dates.isin(train_days).to_numpy())
        val_idx = np.flatnonzero(local_dates.isin(val_days).to_numpy())
        if len(train_idx) and len(val_idx):
            splits.append((train_idx, val_idx))
    return splits


def make_preprocessor(
    numeric: list[str] = NUMERIC_FEATURES, *, for_knn: bool = False
) -> ColumnTransformer:
    """One-hot encode categories, scale numbers.

    `special_day_type` drops "none" so any unseen future event encodes as all zeros
    (the safe "none" baseline) instead of matching an unrelated seen event.
    """
    selected_numeric = (
        [col for col in numeric if col not in KNN_DROPPED_REDUNDANT]
        if for_knn and any(col in numeric for col in ("time_sin", "day_sin"))
        else numeric
    )
    return ColumnTransformer(
        [
            (
                "hotspot",
                OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                ["hotspot_id"],
            ),
            (
                "special_day",
                OneHotEncoder(
                    categories=[SPECIAL_DAY_TYPES],
                    drop=["none"],
                    handle_unknown="ignore",
                    sparse_output=False,
                ),
                ["special_day_type"],
            ),
            ("numbers", StandardScaler(), selected_numeric),
        ]
    )


def make_hgb_preprocessor(numeric: list[str] = NUMERIC_FEATURES) -> ColumnTransformer:
    """Ordinal-encode categories for HistGradientBoostingRegressor's native categorical splits."""
    return ColumnTransformer(
        [
            (
                "categories",
                OrdinalEncoder(
                    handle_unknown="use_encoded_value",
                    unknown_value=np.nan,
                    encoded_missing_value=np.nan,
                ),
                CATEGORICAL_FEATURES,
            ),
            ("numbers", "passthrough", numeric),
        ]
    )


def make_candidates(
    quick: bool = False, numeric: list[str] = NUMERIC_FEATURES
) -> dict[str, tuple[Pipeline, dict]]:
    """Each ML model as (pipeline, small grid of settings to try). quick = tests only."""

    def ohe_pipeline(model: object, *, for_knn: bool = False) -> Pipeline:
        return Pipeline(
            [("prep", make_preprocessor(numeric, for_knn=for_knn)), ("model", model)]
        )

    hgb_pipeline = Pipeline(
        [
            ("prep", make_hgb_preprocessor(numeric)),
            (
                "model",
                HistGradientBoostingRegressor(
                    categorical_features=[0, 1],
                    loss="absolute_error",
                    random_state=42,
                ),
            ),
        ]
    )

    if quick:
        return {
            "knn": (
                ohe_pipeline(KNeighborsRegressor(), for_knn=True),
                {"model__n_neighbors": [5]},
            ),
            "random_forest": (
                ohe_pipeline(RandomForestRegressor(random_state=42)),
                {"model__n_estimators": [10], "model__max_depth": [8]},
            ),
            "gradient_boosting": (
                hgb_pipeline,
                {"model__max_iter": [50]},
            ),
        }
    return {
        "knn": (
            ohe_pipeline(KNeighborsRegressor(), for_knn=True),
            {
                "model__n_neighbors": [10, 20, 40],
                "model__weights": ["uniform", "distance"],
            },
        ),
        "random_forest": (
            # min_samples_leaf and max_depth also keep the saved file small
            ohe_pipeline(RandomForestRegressor(random_state=42)),
            {
                "model__n_estimators": [100],
                "model__max_depth": [12, 18],
                "model__min_samples_leaf": [5, 10],
            },
        ),
        "gradient_boosting": (
            hgb_pipeline,
            {
                "model__learning_rate": [0.05, 0.1],
                "model__max_iter": [200, 400],
                "model__max_leaf_nodes": [15, 31],
            },
        ),
    }


def predict(model: object, features: pd.DataFrame) -> np.ndarray:
    """Predicted ratios, always inside 0..1."""
    return np.clip(np.asarray(model.predict(features), dtype=float), 0.0, 1.0)


def tune(
    features: pd.DataFrame,
    target: pd.Series,
    local_dates: pd.Series,
    quick: bool,
    numeric: list[str],
) -> dict[str, tuple[Pipeline, dict]]:
    """Best settings per ML model, as (unfitted pipeline with them, the settings)."""
    cv = make_date_splits(local_dates, n_splits=3)
    tuned = {}
    for name, (pipeline, grid) in make_candidates(quick, numeric).items():
        search = GridSearchCV(
            pipeline,
            grid,
            cv=cv,
            scoring="neg_mean_absolute_error",
            n_jobs=-1,
        )
        search.fit(features, target)
        tuned[name] = (clone(search.best_estimator_), dict(search.best_params_))
    return tuned


def summarize(per_window: list[dict]) -> dict:
    """Mean of each metric over the windows, and the spread (standard deviation) of the error."""
    maes = [window["mae_ratio"] for window in per_window]
    return {
        "mae_ratio": round(float(np.mean(maes)), 4),
        "mae_ratio_std": round(
            float(np.std(maes, ddof=1)) if len(maes) > 1 else 0.0, 4
        ),
        "level_accuracy": round(
            float(np.mean([w["level_accuracy"] for w in per_window])), 4
        ),
        "macro_f1": round(float(np.mean([w["macro_f1"] for w in per_window])), 4),
        "per_window": per_window,
    }


def add_vs_baseline(results: dict) -> None:
    """How much lower each model's average error is than the baseline's (in percent),
    and in how many windows its error was lower than the baseline's."""
    baseline = results["baseline"]
    for name, metrics in results.items():
        improvement = (
            (baseline["mae_ratio"] - metrics["mae_ratio"]) / baseline["mae_ratio"] * 100
            if baseline["mae_ratio"] > 0
            else 0.0
        )
        metrics["vs_baseline_pct"] = round(float(improvement), 1)
        if name != "baseline":
            metrics["windows_beaten"] = sum(
                mine["mae_ratio"] < theirs["mae_ratio"]
                for mine, theirs in zip(
                    metrics["per_window"], baseline["per_window"], strict=True
                )
            )


def window_masks(data: pd.DataFrame, window: list[date]) -> tuple[pd.Series, pd.Series]:
    """(rows to learn from = all days before the window, rows of the window)."""
    return data["local_date"] < window[0], data["local_date"].isin(window)


def score_on_windows(model: object, run: dict) -> dict:
    """A model trained elsewhere (e.g. the current champion), scored on the same windows."""
    per_window = []
    for window in run["windows"]:
        _, is_test = window_masks(run["data"], window)
        per_window.append(
            compute_metrics(
                run["data"].loc[is_test, "congestion_ratio"].to_numpy(),
                predict(model, run["features"][is_test]),
            )
        )
    return summarize(per_window)


def train_and_compare(
    data: pd.DataFrame,
    quick: bool = False,
    test_from: date | None = None,
    numeric: list[str] = NUMERIC_FEATURES,
) -> dict:
    """Train the 4 models and test them, window by window, on days they never saw.

    `numeric` picks the number inputs of the ML models (scripts/compare_inputs.py
    tries other sets); the baseline only ever uses junction, day type and time.
    """
    data = data.sort_values("slot_time", kind="stable").reset_index(drop=True)
    windows = make_windows(data, test_from)
    features, target = build_features(data), data["congestion_ratio"]

    before_first_window, _ = window_masks(data, windows[0])
    tuned = tune(
        features[before_first_window],
        target[before_first_window],
        data.loc[before_first_window, "local_date"],
        quick,
        numeric,
    )

    names = ["baseline", *tuned]
    per_window: dict[str, list[dict]] = {name: [] for name in names}
    fitted: dict[str, list[object]] = {name: [] for name in names}
    predicted = {name: np.full(len(data), np.nan) for name in names}
    for window in windows:
        is_train, is_test = window_masks(data, window)
        models = {"baseline": BaselineModel()} | {
            name: clone(pipeline) for name, (pipeline, _) in tuned.items()
        }
        for name, model in models.items():
            model.fit(features[is_train], target[is_train])
            guesses = predict(model, features[is_test])
            predicted[name][is_test.to_numpy()] = guesses
            fitted[name].append(model)
            per_window[name].append(
                {
                    "from": window[0].isoformat(),
                    "to": window[-1].isoformat(),
                    **compute_metrics(target[is_test].to_numpy(), guesses),
                }
            )

    results = {name: summarize(per_window[name]) for name in names}
    for name, (_, params) in tuned.items():
        results[name]["best_params"] = params
        logger.info("%s: %s", name, results[name])
    add_vs_baseline(results)
    first_test_day = windows[0][0]
    return {
        "results": results,
        "tuned": {name: pipeline for name, (pipeline, _) in tuned.items()},
        "fitted": fitted,  # per model, one fitted copy per window
        "predicted": predicted,  # per model, its guess for every row in a window
        "windows": windows,
        "inputs": CATEGORICAL_FEATURES + list(numeric),
        "data": data,
        "features": features,
        "train_days": int(data.loc[before_first_window, "local_date"].nunique()),
        "test_days": sum(len(window) for window in windows),
        "test_from": first_test_day,
    }


def ranked_picks(results: dict) -> list[str]:
    """ML models that beat the baseline by >= 5% on average and in most windows,
    best first, then 'baseline'."""

    def good(name: str) -> bool:
        metrics = results[name]
        return metrics["vs_baseline_pct"] >= MIN_IMPROVEMENT_PCT and metrics[
            "windows_beaten"
        ] * 2 > len(metrics["per_window"])

    picks = [name for name in ML_MODELS if name in results and good(name)]
    return sorted(picks, key=lambda name: results[name]["mae_ratio"]) + ["baseline"]


def choose_champion(results: dict) -> str:
    """Best ML model by average error, if it clearly beats the baseline. Else 'baseline'."""
    return ranked_picks(results)[0]


def refit_on_all(name: str, run: dict, data: pd.DataFrame) -> object:
    """The chosen model with its best settings, trained again on ALL days (incl. the windows)."""
    features, target = build_features(data), data["congestion_ratio"]
    if name == "baseline":
        return BaselineModel().fit(features, target)
    return clone(run["tuned"][name]).fit(features, target)


def model_size_mb(model: object) -> float:
    """Size of the saved (compressed joblib) file in MB."""
    buffer = io.BytesIO()
    joblib.dump(model, buffer, compress=JOBLIB_COMPRESS)
    return len(buffer.getvalue()) / 1e6


def negative_mae(model: object, features: pd.DataFrame, target: pd.Series) -> float:
    """Scorer for permutation_importance that works for any model with predict(),
    including BaselineModel, which is not a scikit-learn estimator."""
    return -float(np.mean(np.abs(np.asarray(target) - predict(model, features))))


def feature_importance(name: str, run: dict) -> list[dict]:
    """Permutation importance, averaged over the windows: how much worse the model
    gets on days it never saw when one input is shuffled."""
    importances = []
    for model, window in zip(run["fitted"][name], run["windows"], strict=True):
        _, is_test = window_masks(run["data"], window)
        result = permutation_importance(
            model,
            run["features"][is_test],
            run["data"].loc[is_test, "congestion_ratio"],
            scoring=negative_mae,
            n_repeats=5,
            random_state=42,
        )
        importances.append(result.importances_mean)
    ranked = sorted(
        (
            (feature, value)
            for feature, value in zip(
                run["features"].columns, np.mean(importances, axis=0), strict=True
            )
            if feature in run["inputs"]  # columns the model never sees score 0 anyway
        ),
        key=lambda pair: pair[1],
        reverse=True,
    )
    return [
        {"feature": feature, "importance": round(float(value), 4)}
        for feature, value in ranked[:TOP_FEATURES]
    ]


def pick_and_refit(run: dict, data: pd.DataFrame) -> tuple[str, object]:
    """The best allowed model whose refitted file is under 50 MB (the baseline always is)."""
    for name in ranked_picks(run["results"]):
        model = refit_on_all(name, run, data)
        size = model_size_mb(model)
        if size <= MAX_MODEL_MB or name == "baseline":
            return name, model
        logger.warning(
            "%s is %.0f MB (limit %d MB); trying the next model.",
            name,
            size,
            MAX_MODEL_MB,
        )
    raise AssertionError("unreachable: the baseline is always allowed")


def full_days_by_type(data: pd.DataFrame) -> dict[str, int]:
    """Full days of data per day type, e.g. {'weekday': 5, 'saturday': 1, ...}."""
    slots_per_day = data.groupby("local_date")["slot_time"].nunique()
    full_days = list(slots_per_day[slots_per_day >= MIN_SLOTS_FOR_A_DAY].index)
    types = day_types(
        [day.weekday() for day in full_days],
        [int(days.is_public_holiday(day)) for day in full_days],
    )
    return {
        day_type: int((types == day_type).sum())
        for day_type in ("weekday", "saturday", "sunday_or_holiday")
    }


def build_card(name: str, run: dict, data: pd.DataFrame, notes: str = "") -> dict:
    """The model card saved with the model (data-model.md §2.4), without version/file."""
    results = run["results"]
    in_a_window = ~np.isnan(run["predicted"][name])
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
        # all windows together; each window's guesses come from models that never saw it
        "confusion_matrix": level_confusion_matrix(
            run["data"].loc[in_a_window, "congestion_ratio"].to_numpy(),
            run["predicted"][name][in_a_window],
        ),
        "library_versions": {
            "scikit-learn": sklearn.__version__,
            "pandas": pd.__version__,
            "numpy": np.__version__,
        },
        "notes": notes,
    }
