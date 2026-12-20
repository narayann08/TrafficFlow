"""
train.py: trains the four models, compares them fairly and picks the champion.

Who calls this:  scripts/train_models.py (by hand, and the daily/weekly workflow).
Why it exists:   the honest answer to "does machine learning beat a simple average?".
Rules (docs/reference/ml-design.md):
  - the newest days are the test set; rows are never shuffled;
  - settings are tuned with TimeSeriesSplit on the training days only;
  - an ML model is champion only if it beats the baseline by at least 5%.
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
from sklearn.model_selection import GridSearchCV, TimeSeriesSplit
from sklearn.neighbors import KNeighborsRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from app.levels import LEVEL_THRESHOLDS
from app.ml.baseline import BaselineModel, day_types
from app.ml.dataset import MIN_SLOTS_FOR_A_DAY, days_with_data
from app.ml.evaluate import compute_metrics, level_confusion_matrix
from app.ml.features import (
    CATEGORICAL_FEATURES,
    FEATURES,
    NUMERIC_FEATURES,
    build_features,
)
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
TEST_FRACTION = 0.2
MIN_TEST_DAYS = 3
MAX_MODEL_MB = 50  # Render's free server has 512 MB of memory
TOP_FEATURES = 10


def split_by_time(
    data: pd.DataFrame, test_from: date | None = None
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Oldest days for training, newest days for testing. Never shuffle time-series data.

    With test_from, the test days are exactly the days on or after it (weekly retrain).
    """
    if test_from is not None:
        is_test = data["local_date"] >= test_from
    else:
        days = sorted(data["local_date"].unique())
        n_test_days = max(MIN_TEST_DAYS, round(len(days) * TEST_FRACTION))
        is_test = data["local_date"].isin(set(days[-n_test_days:]))
    return data[~is_test], data[is_test]


def make_preprocessor() -> ColumnTransformer:
    """One-hot encode categories, scale numbers (KNN needs scaling; trees don't mind it)."""
    return ColumnTransformer(
        [
            (
                "categories",
                OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                CATEGORICAL_FEATURES,
            ),
            ("numbers", StandardScaler(), NUMERIC_FEATURES),
        ]
    )


def make_candidates(quick: bool = False) -> dict[str, tuple[Pipeline, dict]]:
    """Each ML model as (pipeline, small grid of settings to try). quick = tests only."""

    def pipeline(model: object) -> Pipeline:
        return Pipeline([("prep", make_preprocessor()), ("model", model)])

    if quick:
        return {
            "knn": (pipeline(KNeighborsRegressor()), {"model__n_neighbors": [5]}),
            "random_forest": (
                pipeline(RandomForestRegressor(random_state=42)),
                {"model__n_estimators": [10], "model__max_depth": [8]},
            ),
            "gradient_boosting": (
                pipeline(HistGradientBoostingRegressor(random_state=42)),
                {"model__max_iter": [50]},
            ),
        }
    return {
        "knn": (
            pipeline(KNeighborsRegressor()),
            {
                "model__n_neighbors": [10, 20, 40],
                "model__weights": ["uniform", "distance"],
            },
        ),
        "random_forest": (
            # min_samples_leaf and max_depth also keep the saved file small
            pipeline(RandomForestRegressor(random_state=42)),
            {
                "model__n_estimators": [100],
                "model__max_depth": [12, 18],
                "model__min_samples_leaf": [5, 10],
            },
        ),
        "gradient_boosting": (
            pipeline(HistGradientBoostingRegressor(random_state=42)),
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


def evaluate_model(model: object, features: pd.DataFrame, rows: pd.DataFrame) -> dict:
    """The metrics of one fitted model on some rows (and their features)."""
    return compute_metrics(
        rows["congestion_ratio"].to_numpy(), predict(model, features)
    )


def add_vs_baseline(results: dict) -> None:
    """How much lower each model's error is than the baseline's, in percent."""
    baseline_mae = results["baseline"]["mae_ratio"]
    for metrics in results.values():
        improvement = (
            (baseline_mae - metrics["mae_ratio"]) / baseline_mae * 100
            if baseline_mae > 0
            else 0.0
        )
        metrics["vs_baseline_pct"] = round(float(improvement), 1)


def train_and_compare(
    data: pd.DataFrame, quick: bool = False, test_from: date | None = None
) -> dict:
    """Train the 4 models on old days, test them on the newest days, return everything."""
    data = data.sort_values("slot_time", kind="stable").reset_index(drop=True)
    train_rows, test_rows = split_by_time(data, test_from)
    if train_rows.empty or test_rows.empty:
        raise ValueError("Need both training days and test days to compare models.")
    X_train, y_train = build_features(train_rows), train_rows["congestion_ratio"]
    X_test = build_features(test_rows)

    fitted = {"baseline": BaselineModel().fit(X_train, y_train)}
    results = {"baseline": evaluate_model(fitted["baseline"], X_test, test_rows)}
    for name, (pipeline, grid) in make_candidates(quick).items():
        search = GridSearchCV(
            pipeline,
            grid,
            cv=TimeSeriesSplit(n_splits=3),  # valid because rows are sorted by time
            scoring="neg_mean_absolute_error",
            n_jobs=-1,
        )
        search.fit(X_train, y_train)
        fitted[name] = search.best_estimator_
        results[name] = evaluate_model(search.best_estimator_, X_test, test_rows)
        results[name]["best_params"] = dict(search.best_params_)
        logger.info("%s: %s", name, results[name])
    add_vs_baseline(results)
    return {
        "results": results,
        "fitted": fitted,
        "X_test": X_test,
        "train_rows": train_rows,
        "test_rows": test_rows,
        "train_days": int(train_rows["local_date"].nunique()),
        "test_days": int(test_rows["local_date"].nunique()),
    }


def ranked_picks(results: dict) -> list[str]:
    """ML models that beat the baseline by >= 5%, best first, then 'baseline'."""
    good = [
        name
        for name in ML_MODELS
        if name in results and results[name]["vs_baseline_pct"] >= MIN_IMPROVEMENT_PCT
    ]
    return sorted(good, key=lambda name: results[name]["mae_ratio"]) + ["baseline"]


def choose_champion(results: dict) -> str:
    """Best ML model by MAE, but only if it beats the baseline by >= 5%. Otherwise 'baseline'."""
    return ranked_picks(results)[0]


def refit_on_all(name: str, run: dict, data: pd.DataFrame) -> object:
    """The chosen model with its best settings, trained again on ALL days (train + test)."""
    features, target = build_features(data), data["congestion_ratio"]
    if name == "baseline":
        return BaselineModel().fit(features, target)
    return clone(run["fitted"][name]).fit(features, target)


def model_size_mb(model: object) -> float:
    """Size of the saved (joblib) file in MB."""
    buffer = io.BytesIO()
    joblib.dump(model, buffer)
    return len(buffer.getvalue()) / 1e6


def feature_importance(name: str, run: dict) -> list[dict]:
    """Permutation importance on the test days: how much worse the model gets per shuffled input."""
    model = run["fitted"][name]  # fitted on training days only, so the test is fair
    result = permutation_importance(
        model,
        run["X_test"],
        run["test_rows"]["congestion_ratio"],
        scoring="neg_mean_absolute_error",
        n_repeats=5,
        random_state=42,
    )
    ranked = sorted(
        zip(FEATURES, result.importances_mean, strict=True),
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
    test_rows = run["test_rows"]
    champion_predictions = predict(run["fitted"][name], run["X_test"])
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
            "train_days": run["train_days"],
            "test_days": run["test_days"],
            "test_from": min(test_rows["local_date"]).isoformat(),
            "rows": len(data),
            "hotspots": int(data["hotspot_id"].nunique()),
        },
        "features": FEATURES,
        "level_thresholds": {level: minimum for minimum, level in LEVEL_THRESHOLDS},
        "comparison": [
            {"name": model_name, **metrics} for model_name, metrics in results.items()
        ],
        "best_params": results[name].get("best_params", {}),
        "feature_importance": feature_importance(name, run),
        "confusion_matrix": level_confusion_matrix(
            test_rows["congestion_ratio"].to_numpy(), champion_predictions
        ),
        "library_versions": {
            "scikit-learn": sklearn.__version__,
            "pandas": pd.__version__,
            "numpy": np.__version__,
        },
        "notes": notes,
    }
