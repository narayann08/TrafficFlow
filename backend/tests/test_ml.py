"""
test_ml.py: checks features, the baseline, the metrics, training and the model store.

Why it exists: the ML rules (Indian time, holidays, split by date, the 5% champion
rule, one champion at a time) are easy to break silently. Synthetic data only.
"""

from datetime import UTC, date, datetime, timedelta

import mongomock
import mongomock.gridfs
import numpy as np
import pandas as pd
import pytest

from app import db
from app.ml import model_store, train
from app.ml.baseline import ANY_DAY, EVERYWHERE, SAME_DAY_TYPE, BaselineModel
from app.ml.champion import build_card, choose_champion, pick_and_refit
from app.ml.dataset import days_with_data, load_training_data
from app.ml.evaluate import compute_metrics, level_confusion_matrix
from app.ml.features import ALL_FEATURES, FEATURES, build_features
from app.ml.splits import make_date_splits, make_windows
from app.ml.train import score_on_windows, train_and_compare
from tests.ml_data import make_rows

mongomock.gridfs.enable_gridfs_integration()


def one_row(
    slot_time: str, rain: float | None = 0.0, temp: float | None = 22.0
) -> pd.DataFrame:
    return pd.DataFrame(
        {
            "hotspot_id": ["paldi-cross-roads"],
            "slot_time": pd.to_datetime([slot_time], utc=True),
            "rain_mm": [rain],
            "temperature_c": [temp],
        }
    )


def test_features_use_indian_time() -> None:
    features = build_features(one_row("2027-01-20T03:30:00Z"))  # = 09:00 IST
    assert features.loc[0, "hour"] == 9
    assert features.loc[0, "minute_of_day"] == 540
    assert features.loc[0, "day_of_week"] == 2  # Wednesday
    assert list(features.columns) == ALL_FEATURES


def test_republic_day_is_a_holiday_and_missing_weather_is_safe() -> None:
    features = build_features(one_row("2027-01-26T06:30:00Z", rain=None, temp=None))
    assert features.loc[0, "is_holiday"] == 1
    assert features.loc[0, "rain_mm"] == 0.0
    assert features.loc[0, "temperature_c"] == 28.0
    assert features.loc[0, "is_raining"] == 0


def test_uttarayan_is_a_festival() -> None:
    features = build_features(one_row("2027-01-14T06:30:00Z", rain=2.0))
    assert features.loc[0, "special_day_type"] == "festival"
    assert features.loc[0, "is_raining"] == 1


def test_baseline_uses_the_same_slot_and_falls_back() -> None:
    rows = make_rows(date(2026, 12, 14), 7)  # Mon..Sun
    features = build_features(rows)
    model = BaselineModel().fit(features, rows["congestion_ratio"])
    # every weekday (Mon-Fri) at 09:00 at Paldi shares one average
    weekday_9 = features[
        (features["day_of_week"] < 5)
        & (features["minute_of_day"] == 540)
        & (features["hotspot_id"] == "paldi-cross-roads")
    ]
    expected = rows.loc[weekday_9.index, "congestion_ratio"].mean()
    assert len(weekday_9) == 5
    assert model.predict(weekday_9.iloc[0:1])[0] == pytest.approx(expected)
    unseen = features.iloc[0:1].copy()
    unseen["hotspot_id"] = "new-junction"
    assert model.predict(unseen)[0] == pytest.approx(rows["congestion_ratio"].mean())


def sunday_from_six_pm() -> pd.DataFrame:
    """Mon 14 Dec .. Sat 19 Dec in full, and Sunday 20 Dec only from 18:00 IST."""
    rows = make_rows(date(2026, 12, 14), 7)
    local_hour = rows["slot_time"].dt.tz_convert("Asia/Kolkata").dt.hour
    return rows[(rows["local_date"] < date(2026, 12, 20)) | (local_hour >= 18)]


def test_baseline_falls_back_to_the_same_slot_on_any_day() -> None:
    rows = sunday_from_six_pm()
    model = BaselineModel().fit(build_features(rows), rows["congestion_ratio"])
    sunday = build_features(make_rows(date(2026, 12, 27), 1))  # a full Sunday
    paldi = sunday[sunday["hotspot_id"] == "paldi-cross-roads"]
    sources = model.sources(paldi)
    hours = paldi["minute_of_day"] // 60
    assert all(s == ANY_DAY for s, h in zip(sources, hours) if h < 18)
    assert all(s == SAME_DAY_TYPE for s, h in zip(sources, hours) if h >= 18)

    # 09:00 on a Sunday before any Sunday 09:00 was seen: the 09:00 of all days,
    # not a flat line at the junction's all-day average
    nine = paldi[paldi["minute_of_day"] == 540]
    seen_at_nine = build_features(rows)
    seen_at_nine = seen_at_nine[
        (seen_at_nine["minute_of_day"] == 540)
        & (seen_at_nine["hotspot_id"] == "paldi-cross-roads")
    ]
    expected = rows.loc[seen_at_nine.index, "congestion_ratio"].mean()
    assert model.predict(nine)[0] == pytest.approx(expected)
    assert model.days_behind(nine) == [0]
    assert model.days_behind(paldi[paldi["minute_of_day"] == 18 * 60]) == [1]

    unseen = paldi.iloc[0:1].copy()
    unseen["hotspot_id"] = "new-junction"
    assert model.sources(unseen) == [EVERYWHERE]


def test_perfect_predictions_score_perfectly() -> None:
    truth = np.array([0.9, 0.7, 0.5, 0.2])
    metrics = compute_metrics(truth, truth)
    assert metrics == {"mae_ratio": 0.0, "level_accuracy": 1.0, "macro_f1": 1.0}
    assert level_confusion_matrix(truth, truth) == [
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [0, 0, 1, 0],
        [0, 0, 0, 1],
    ]


def test_macro_f1_ignores_levels_that_never_happened() -> None:
    # a quiet test day: no high or heavy at all, and none predicted
    truth = np.array([0.9, 0.9, 0.7, 0.7])
    assert compute_metrics(truth, truth)["macro_f1"] == 1.0
    # predicting a jam that never came is still a mistake
    assert compute_metrics(truth, np.array([0.9, 0.9, 0.7, 0.3]))["macro_f1"] < 1.0


def test_windows_are_consecutive_and_newest_last() -> None:
    def day(n: int) -> date:
        return date(2026, 12, 13) + timedelta(days=n)

    nine_days = make_rows(day(1), 9)  # 14..22 Dec: 5 one-day windows, 4 days to learn
    assert make_windows(nine_days) == [[day(n)] for n in range(5, 10)]

    thirty = make_rows(date(2026, 12, 14), 30)  # 2-day windows, the newest 10 days (~33% test)
    windows = make_windows(thirty)
    assert len(windows) == 5
    assert all(len(window) == 2 for window in windows)
    assert windows[-1][-1] == day(30)
    flat = [d for window in windows for d in window]
    assert flat == sorted(flat) == [day(n) for n in range(21, 31)]

    # partial outage day (only 2 slots) is excluded from test windows when full days exist
    partial_day = make_rows(day(31), 1).iloc[:2]
    with_partial = pd.concat([thirty, partial_day], ignore_index=True)
    assert all(day(31) not in window for window in make_windows(with_partial))

    # weekly retrain: exactly the days from test_from, in order
    windows = make_windows(thirty, test_from=day(24))
    assert [d for window in windows for d in window] == [day(n) for n in range(24, 31)]
    assert len(windows) == 5

    with pytest.raises(ValueError):
        make_windows(make_rows(day(1), 4))


def test_champion_must_win_on_average_and_in_most_windows() -> None:
    def result(mae: float, vs: float, won: int = 3) -> dict:
        return {
            "mae_ratio": mae,
            "vs_baseline_pct": vs,
            "windows_beaten": won,
            "per_window": [{}] * 5,
        }

    results = {
        "baseline": result(0.1, 0.0),
        "knn": result(0.097, 3.0),
        "random_forest": result(0.098, 2.0),
        "gradient_boosting": result(0.099, 1.0),
    }
    assert choose_champion(results) == "baseline"
    results["random_forest"] = result(0.09, 10.0)
    assert choose_champion(results) == "random_forest"
    # 10% better on average, but only thanks to 2 lucky windows of 5
    results["random_forest"] = result(0.09, 10.0, won=2)
    assert choose_champion(results) == "baseline"


def test_training_on_a_clear_pattern_beats_the_baseline() -> None:
    rows = make_rows(date(2026, 12, 14), 14)
    run = train_and_compare(rows, quick=True)
    results = run["results"]
    assert set(results) == {"baseline", "knn", "random_forest", "gradient_boosting"}
    assert len(run["windows"]) == 5
    for metrics in results.values():
        assert 0 <= metrics["mae_ratio"] < 0.2
        assert len(metrics["per_window"]) == 5
        assert metrics["mae_ratio"] == pytest.approx(
            np.mean([w["mae_ratio"] for w in metrics["per_window"]]), abs=1e-4
        )
    # the weekday peaks need more than "same slot, same day type" can learn from
    # a few noisy days; at least the trees must not lose to it
    assert results["random_forest"]["mae_ratio"] <= results["baseline"]["mae_ratio"]
    assert run["train_days"] == 9  # 14 days, 5 one-day windows
    # the baseline scored "from outside" gives exactly its own window scores
    assert score_on_windows(run["fitted"]["baseline"][-1], run)["per_window"][-1] == {
        key: value
        for key, value in results["baseline"]["per_window"][-1].items()
        if key not in ("from", "to")
    }
    name, model = pick_and_refit(run, rows)
    card = build_card(name, run, rows)
    assert card["training_data"]["rows"] == len(rows)
    assert card["training_data"]["hotspots"] == 2
    assert card["training_data"]["test_windows"] == 5
    assert card["training_data"]["days_by_type"] == {
        "weekday": 9,
        "saturday": 2,
        "sunday_or_holiday": 3,  # 2 Sundays and Christmas Day
    }
    assert len(card["comparison"]) == 4
    # every slot of the 5 test days is in the confusion matrix, once
    assert sum(map(sum, card["confusion_matrix"])) == 5 * 48 * 2
    assert card["feature_importance"]
    assert model.predict(build_features(rows.iloc[:3])).shape == (3,)


def test_the_baseline_is_tested_as_the_website_runs_it(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # only the 28 days before each window, not all 40: the website forgets old days too
    monkeypatch.setattr(train, "tune", lambda *args: ({}, {}))  # no ML models here
    first_day = date(2027, 1, 1)
    rows = make_rows(first_day, 40)
    run = train_and_compare(rows)
    assert run["windows"][-1][0] == first_day + timedelta(days=38)
    learned = rows[
        (rows["local_date"] >= first_day + timedelta(days=10))
        & (rows["local_date"] < first_day + timedelta(days=38))
    ]
    average = run["fitted"]["baseline"][-1].overall_average
    assert average == pytest.approx(learned["congestion_ratio"].mean())


def test_a_baseline_champion_gets_a_full_card() -> None:
    # the card is built for whichever model won, and the baseline is not a
    # scikit-learn estimator: importance and confusion matrix must still work
    rows = make_rows(date(2026, 12, 14), 9)
    run = train_and_compare(rows, quick=True)
    card = build_card("baseline", run, rows)
    importance = {
        item["feature"]: item["importance"] for item in card["feature_importance"]
    }
    assert importance["minute_of_day"] > 0  # the baseline looks up the half hour
    assert importance.get("rain_mm", 0) == 0  # and never looks at rain
    assert sum(map(sum, card["confusion_matrix"])) == 5 * 48 * 2


def test_models_do_not_use_temperature() -> None:
    # temperature mostly repeats the time of day (features.py); it must not reach a model
    rows = make_rows(date(2026, 12, 14), 9)
    run = train_and_compare(rows, quick=True)
    assert "temperature_c" not in run["inputs"]
    features = build_features(rows.iloc[:96])
    hotter = features.assign(temperature_c=features["temperature_c"] + 15)
    for name in ("knn", "random_forest", "gradient_boosting"):
        model = run["fitted"][name][-1]
        assert np.array_equal(model.predict(features), model.predict(hotter)), name
    card = build_card("random_forest", run, rows)
    assert card["features"] == FEATURES
    assert "temperature_c" not in {
        item["feature"] for item in card["feature_importance"]
    }


def test_days_with_data_ignores_partial_days() -> None:
    rows = make_rows(date(2026, 12, 14), 3)
    partial = rows[rows["slot_time"] >= rows["slot_time"].iloc[-10]]
    assert days_with_data(rows) == 3
    assert days_with_data(partial) == 0
    assert days_with_data(rows, since=date(2026, 12, 15)) == 2


@pytest.fixture
def fake_db(monkeypatch: pytest.MonkeyPatch) -> mongomock.Database:
    database = mongomock.MongoClient(tz_aware=True)["test"]
    monkeypatch.setattr(db, "_database", database)
    return database


def test_dataset_joins_weather_by_time(fake_db: mongomock.Database) -> None:
    slot = datetime(2026, 12, 15, 3, 30, tzinfo=UTC)
    fake_db["tile_readings"].insert_many(
        [
            {"hotspot_id": "a", "slot_time": slot, "congestion_ratio": 0.5},
            {
                "hotspot_id": "a",
                "slot_time": slot + timedelta(hours=3),
                "congestion_ratio": 0.9,
            },
        ]
    )
    fake_db["weather"].insert_one(
        {
            "slot_time": slot,
            "precipitation_mm": 0.5,  # 15-min accumulation -> 2.0 mm/hr
            "rain_mm": 0.25,
            "temperature_c": 20.0,
        }
    )
    data = load_training_data()
    assert list(data["congestion_ratio"]) == [0.5, 0.9]
    assert data.loc[0, "rain_mm"] == 2.0
    assert np.isnan(data.loc[1, "rain_mm"])  # weather 3 h older: too old to use
    assert data.loc[0, "local_date"] == date(2026, 12, 15)

    assert len(load_training_data(first_day=date(2026, 12, 16))) == 0
    assert len(load_training_data(last_day=date(2026, 12, 15))) == 2

    # the first slot of a day joins weather saved just before IST midnight (falls back to rain_mm)
    midnight = datetime(2026, 12, 16, 18, 30, tzinfo=UTC)  # 17 Dec 00:00 IST
    fake_db["tile_readings"].insert_one(
        {"hotspot_id": "a", "slot_time": midnight, "congestion_ratio": 0.8}
    )
    fake_db["weather"].insert_one(
        {
            "slot_time": midnight - timedelta(minutes=20),
            "rain_mm": 0.75,  # 15-min accumulation -> 3.0 mm/hr
            "temperature_c": 18.0,
        }
    )
    first = load_training_data(first_day=date(2026, 12, 17))
    assert list(first["rain_mm"]) == [3.0]


def test_model_store_keeps_one_champion(fake_db: mongomock.Database) -> None:
    model = BaselineModel().fit(
        build_features(make_rows(date(2026, 12, 14), 1)),
        make_rows(date(2026, 12, 14), 1)["congestion_ratio"],
    )
    assert model_store.load_champion() == (None, None)
    for day in (1, 2, 3):
        version = model_store.next_version("baseline", date(2027, 1, 1))
        created = datetime(2027, 1, day, tzinfo=UTC)
        model_store.save_model(model, {"version": version, "created_at": created})
        model_store.set_champion(version)
    assert [c["version"] for c in model_store.list_models()] == [
        "2027-01-01-baseline-3",
        "2027-01-01-baseline-2",
        "2027-01-01-baseline",
    ]
    loaded, card = model_store.load_champion()
    assert card["version"] == "2027-01-01-baseline-3"
    assert isinstance(loaded, BaselineModel)
    assert fake_db["model_registry"].count_documents({"is_champion": True}) == 1

    model_store.set_champion("2027-01-01-baseline")  # the oldest is champion now
    assert model_store.cleanup_old_models(keep=1) == 1  # only -2 goes
    assert model_store.load_champion()[1]["version"] == "2027-01-01-baseline"
    with pytest.raises(ValueError):
        model_store.set_champion("2027-01-01-baseline-2")  # its file is gone
    with pytest.raises(ValueError):
        model_store.set_champion("no-such-version")

    # Missing GridFS file degrades cleanly to (None, None) instead of raising NoFile
    fake_db[model_store.REGISTRY].update_one(
        {"is_champion": True}, {"$set": {"gridfs_id": "missing-id"}}
    )
    assert model_store.load_champion() == (None, None)


def test_a_champion_file_that_cannot_be_opened_counts_as_missing(
    fake_db: mongomock.Database,
) -> None:
    file_id = model_store._bucket(fake_db).put(b"saved by another scikit-learn version")
    fake_db[model_store.REGISTRY].insert_one(
        {"version": "v1", "is_champion": True, "gridfs_id": file_id,
         "created_at": datetime(2027, 1, 1, tzinfo=UTC)}
    )  # fmt: skip
    assert model_store.load_champion() == (None, None)


def test_date_splits_never_split_a_day_across_train_and_val() -> None:
    rows = make_rows(date(2026, 12, 14), 10)
    splits = make_date_splits(rows["local_date"], n_splits=3)
    assert len(splits) == 3
    for train_idx, val_idx in splits:
        train_days = set(rows.loc[train_idx, "local_date"])
        val_days = set(rows.loc[val_idx, "local_date"])
        assert train_days.isdisjoint(val_days)
        assert max(train_days) < min(val_days)


def test_unseen_special_day_type_matches_none_baseline() -> None:
    rows = make_rows(date(2026, 12, 14), 10)
    run = train_and_compare(rows, quick=True)
    sample = build_features(rows.iloc[:4]).copy()
    sample["special_day_type"] = "none"
    unseen = sample.copy()
    unseen["special_day_type"] = "eclipse"
    for name in ("knn", "random_forest"):
        model = run["fitted"][name][-1]
        assert np.allclose(model.predict(sample), model.predict(unseen))
