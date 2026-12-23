"""
models.py: the three machine learning models, and the settings we try for each.

Who calls this:  ml/train.py (training), services/predictor.py (predict), the model page
Why it exists:   how a model is BUILT is here; how it is TESTED is in train.py.
                 (The fourth model, the plain average, is in baseline.py.)

Each model is a scikit-learn Pipeline with two steps:
    prep    turns the inputs (junction names, hours, ...) into numbers that fit the model
    model   learns from those numbers
As one object, the prep is learned from the training days only, and is saved in the
same file as the model, so it can't be forgotten when forecasting.
"""

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.neighbors import KNeighborsRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder, StandardScaler

from app.ml.features import CATEGORICAL_FEATURES, NUMERIC_FEATURES

ML_MODELS = ["knn", "random_forest", "gradient_boosting"]
MODEL_LABELS = {
    "baseline": "Baseline (historical average)",
    "knn": "KNN",
    "random_forest": "Random Forest",
    "gradient_boosting": "Gradient Boosting",
}
SPECIAL_DAY_TYPES = ["none", "festival", "match", "procession", "other"]
# KNN measures distances between rows. The clock and the weekday are already in the
# sin/cos inputs; counting them twice would drown out which junction it is.
KNN_LEAVES_OUT = {"hour", "minute_of_day", "day_of_week"}

# Every combination of these is tried (see tune() in train.py). The lists are short on
# purpose: training has to finish in minutes, and few days can't justify more.
SETTINGS_TO_TRY = {
    "knn": {
        "model__n_neighbors": [10, 20, 40],
        "model__weights": ["uniform", "distance"],
    },
    "random_forest": {
        "model__n_estimators": [100],
        "model__max_depth": [12, 18],  # these two also keep the saved file small
        "model__min_samples_leaf": [5, 10],
    },
    "gradient_boosting": {
        "model__learning_rate": [0.05, 0.1],
        "model__max_iter": [200, 400],
        "model__max_leaf_nodes": [15, 31],
    },
}
QUICK_SETTINGS = {  # for the tests: one small, fast version of each model
    "knn": {"model__n_neighbors": [5]},
    "random_forest": {"model__n_estimators": [10], "model__max_depth": [8]},
    "gradient_boosting": {"model__max_iter": [50]},
}


def make_candidates(
    quick: bool = False, numeric: list[str] = NUMERIC_FEATURES
) -> dict[str, tuple[Pipeline, dict]]:
    """Each ML model by name, as (untrained pipeline, the settings to try)."""
    settings_to_try = QUICK_SETTINGS if quick else SETTINGS_TO_TRY
    pipelines = {
        "knn": knn(numeric),
        "random_forest": random_forest(numeric),
        "gradient_boosting": gradient_boosting(numeric),
    }
    return {
        name: (pipeline, settings_to_try[name]) for name, pipeline in pipelines.items()
    }


def knn(numeric: list[str]) -> Pipeline:
    """K nearest neighbours: find the most similar past half hours and average them."""
    kept = [name for name in numeric if name not in KNN_LEAVES_OUT]
    return Pipeline([("prep", one_hot_prep(kept)), ("model", KNeighborsRegressor())])


def random_forest(numeric: list[str]) -> Pipeline:
    """100 decision trees, each grown on a random sample of the rows; their answers are averaged."""
    model = RandomForestRegressor(random_state=42)
    return Pipeline([("prep", one_hot_prep(numeric)), ("model", model)])


def gradient_boosting(numeric: list[str]) -> Pipeline:
    """Small decision trees built one after another, each correcting the ones before it."""
    model = HistGradientBoostingRegressor(
        loss="absolute_error",  # what we are scored on (MAE), and calm about odd readings
        categorical_features=[0, 1],  # the first two columns that category_prep() makes
        random_state=42,
    )
    return Pipeline([("prep", category_prep(numeric)), ("model", model)])


def one_hot_prep(numeric: list[str]) -> ColumnTransformer:
    """For KNN and Random Forest: names become 0/1 columns, numbers get the same scale.

    A kind of special day that was never seen in training becomes all zeros, the
    same as "none", instead of being mistaken for another kind.
    """
    junction = OneHotEncoder(handle_unknown="ignore", sparse_output=False)
    special_day = OneHotEncoder(
        categories=[SPECIAL_DAY_TYPES],
        drop=["none"],
        handle_unknown="ignore",
        sparse_output=False,
    )
    return ColumnTransformer(
        [
            ("hotspot", junction, ["hotspot_id"]),
            ("special_day", special_day, ["special_day_type"]),
            ("numbers", StandardScaler(), numeric),
        ]
    )


def category_prep(numeric: list[str]) -> ColumnTransformer:
    """For Gradient Boosting, which understands categories: names become numbers 0, 1, 2, ..."""
    names_to_numbers = OrdinalEncoder(
        handle_unknown="use_encoded_value",
        unknown_value=np.nan,
        encoded_missing_value=np.nan,
    )
    return ColumnTransformer(
        [
            ("categories", names_to_numbers, CATEGORICAL_FEATURES),
            ("numbers", "passthrough", numeric),
        ]
    )


def predict(model: object, features: pd.DataFrame) -> np.ndarray:
    """What any of the four models predicts for these rows, always between 0 and 1."""
    return np.clip(np.asarray(model.predict(features), dtype=float), 0.0, 1.0)
