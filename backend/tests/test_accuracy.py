"""
test_accuracy.py: checks tracked accuracy: daily forecast snapshots, scoring them
against the readings, the /api/model/accuracy endpoint and the daily runner.

Why it exists: tracked accuracy is the honest number on the model page. It must
never count a slot the forecast was saved after, never count a missed collection
as a wrong forecast, and re-scoring a day must replace its score, not add one.
"""

from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta

import mongomock
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app import db
from app.ml import model_store
from app.ml.dataset import local_midnight_utc
from app.services import accuracy, weather
from app.timeutil import today_local
from scripts import daily_forecasts
from tests.conftest import HOTSPOT_ID

DAY = date(2027, 1, 20)  # a Wednesday


@pytest.fixture
def one_junction(monkeypatch: pytest.MonkeyPatch) -> None:
    """Snapshots for one junction only, no weather and no trained model."""
    monkeypatch.setattr(
        accuracy, "load_hotspots", lambda: [{"id": HOTSPOT_ID, "name": "Paldi"}]
    )
    monkeypatch.setattr(
        weather,
        "get_hourly_forecast",
        lambda: pd.DataFrame(columns=weather.FORECAST_COLUMNS),
    )
    monkeypatch.setattr(model_store, "load_champion", lambda: (None, None))

    def bulk_upserts(self: mongomock.Collection, operations: list) -> None:
        # mongomock cannot read pymongo's UpdateOne; apply them one by one instead
        for operation in operations:
            self.update_one(operation._filter, operation._doc, upsert=operation._upsert)

    monkeypatch.setattr(mongomock.Collection, "bulk_write", bulk_upserts)


def fill_days(
    add_reading: Callable[..., datetime], first: date, n_days: int, ratio: float
) -> None:
    """48 readings a day for HOTSPOT_ID, the same ratio all day."""
    for day_number in range(n_days):
        start = local_midnight_utc(first + timedelta(days=day_number))
        for slot in range(48):
            add_reading(slot_time=start + timedelta(minutes=30 * slot), ratio=ratio)


def save_snapshot(
    fake_db: mongomock.Database,
    slot_time: datetime,
    predicted: float,
    baseline: float,
    made_at: datetime,
    made_on: date = DAY,
) -> None:
    fake_db[accuracy.SNAPSHOTS].insert_one(
        {
            "hotspot_id": HOTSPOT_ID,
            "slot_time": slot_time,
            "made_on": made_on.isoformat(),
            "made_at": made_at,
            "model_version": None,
            "method": "baseline",
            "predicted_ratio": predicted,
            "predicted_level": accuracy.ratio_to_level(predicted),
            "baseline_ratio": baseline,
            "baseline_level": accuracy.ratio_to_level(baseline),
        }
    )


def test_snapshot_needs_three_days(
    fake_db: mongomock.Database, one_junction: None
) -> None:
    assert accuracy.snapshot_day(DAY) == 0
    assert not accuracy.has_snapshot(DAY)


def test_snapshot_learns_only_from_earlier_days(
    fake_db: mongomock.Database,
    one_junction: None,
    add_reading: Callable[..., datetime],
) -> None:
    fill_days(add_reading, DAY - timedelta(days=3), 3, ratio=0.9)
    fill_days(add_reading, DAY, 1, ratio=0.2)  # the day itself must not leak in
    assert accuracy.snapshot_day(DAY) == 48
    saved = list(fake_db[accuracy.SNAPSHOTS].find({"made_on": DAY.isoformat()}))
    assert len(saved) == 48
    assert {s["predicted_ratio"] for s in saved} == {0.9}
    assert {s["baseline_ratio"] for s in saved} == {0.9}
    assert {s["method"] for s in saved} == {"baseline"}
    assert saved[0]["slot_time"].replace(tzinfo=UTC) == local_midnight_utc(DAY)

    # saving again overwrites instead of doubling
    assert accuracy.snapshot_day(DAY) == 48
    assert fake_db[accuracy.SNAPSHOTS].count_documents({}) == 48


@pytest.mark.parametrize(
    ("model_name", "method", "predicted"),
    [("baseline", "baseline", 0.9), ("random_forest", "model", 0.5)],
)
def test_snapshot_saves_what_the_website_shows(
    fake_db: mongomock.Database,
    one_junction: None,
    add_reading: Callable[..., datetime],
    monkeypatch: pytest.MonkeyPatch,
    model_name: str,
    method: str,
    predicted: float,
) -> None:
    class SavedModel:
        def predict(self, features: pd.DataFrame) -> list[float]:
            return [0.5] * len(features)

    card = {"version": "v1", "model_name": model_name, "training_data": {"days": 9}}
    monkeypatch.setattr(model_store, "load_champion", lambda: (SavedModel(), card))
    fill_days(add_reading, DAY - timedelta(days=3), 3, ratio=0.9)
    accuracy.snapshot_day(DAY)
    saved = list(fake_db[accuracy.SNAPSHOTS].find({}))
    # a baseline champion is fitted again from the readings, a trained model is used as saved
    assert {s["predicted_ratio"] for s in saved} == {predicted}
    assert {s["baseline_ratio"] for s in saved} == {0.9}
    assert {(s["method"], s["model_version"]) for s in saved} == {(method, "v1")}


def test_score_counts_only_slots_with_a_forecast_and_a_reading(
    fake_db: mongomock.Database, add_reading: Callable[..., datetime]
) -> None:
    start = local_midnight_utc(DAY)
    early = start - timedelta(hours=1)
    # slot 0: right level (low), slot 1: wrong level, slot 2: no reading
    save_snapshot(fake_db, start, predicted=0.9, baseline=0.5, made_at=early)
    save_snapshot(
        fake_db,
        start + timedelta(minutes=30),
        predicted=0.9,
        baseline=0.9,
        made_at=early,
    )
    save_snapshot(
        fake_db,
        start + timedelta(minutes=60),
        predicted=0.9,
        baseline=0.9,
        made_at=early,
    )
    add_reading(slot_time=start, ratio=0.95)
    add_reading(slot_time=start + timedelta(minutes=30), ratio=0.45)

    score = accuracy.score_day(DAY)
    assert score is not None
    assert score["n_slots"] == 2
    assert score["level_accuracy"] == 0.5
    assert score["baseline_level_accuracy"] == 0.0
    assert score["mae_ratio"] == pytest.approx((0.05 + 0.45) / 2, abs=1e-4)
    assert score["per_hotspot"][0]["hotspot_id"] == HOTSPOT_ID
    assert score["per_hotspot"][0]["n_slots"] == 2

    # re-scoring replaces the day's score
    accuracy.score_day(DAY)
    assert fake_db[accuracy.SCORES].count_documents({}) == 1
    assert accuracy.has_score(DAY)


def test_rush_hours_are_scored_on_their_own(
    fake_db: mongomock.Database,
    add_reading: Callable[..., datetime],
    client: TestClient,
) -> None:
    start = local_midnight_utc(DAY)
    early = start - timedelta(hours=1)
    # hour of the day -> real ratio; every forecast says 0.9 (free flow)
    reality = {2: 0.95, 3: 0.95, 9: 0.95, 11: 0.95, 18: 0.5}
    for hour, ratio in reality.items():
        slot = start + timedelta(hours=hour)
        save_snapshot(fake_db, slot, predicted=0.9, baseline=0.5, made_at=early)
        add_reading(slot_time=slot, ratio=ratio)

    score = accuracy.score_day(DAY)
    assert score["level_accuracy"] == 0.8  # 4 of 5
    assert score["rush_n_slots"] == 2  # 9 am and 6 pm; 11 am is already past the rush
    assert score["rush_level_accuracy"] == 0.5
    assert score["rush_baseline_level_accuracy"] == 0.5

    # a day scored before rush hours were kept apart doesn't pull the average down
    fake_db[accuracy.SCORES].insert_one(
        {
            "date": "2027-01-19",
            "model_version": None,
            "method": "baseline",
            "n_slots": 100,
            "mae_ratio": 0.05,
            "level_accuracy": 0.9,
            "baseline_mae_ratio": 0.05,
            "baseline_level_accuracy": 0.9,
        }
    )
    body = client.get("/api/model/accuracy").json()
    assert body["summary"]["avg_rush_level_accuracy"] == 0.5
    assert body["days"][0]["rush_level_accuracy"] is None
    assert body["days"][1]["rush_n_slots"] == 2


def test_a_day_without_rush_hour_readings_has_no_rush_score(
    fake_db: mongomock.Database, add_reading: Callable[..., datetime]
) -> None:
    start = local_midnight_utc(DAY)
    early = start - timedelta(hours=1)
    save_snapshot(fake_db, start, predicted=0.9, baseline=0.9, made_at=early)
    add_reading(slot_time=start, ratio=0.95)
    score = accuracy.score_day(DAY)
    assert score["rush_n_slots"] == 0
    assert score["rush_level_accuracy"] is None
    assert accuracy.get_recent_scores(30)["summary"]["avg_rush_level_accuracy"] is None


def test_forecast_saved_late_skips_slots_already_started(
    fake_db: mongomock.Database, add_reading: Callable[..., datetime]
) -> None:
    start = local_midnight_utc(DAY)
    made_at = start + timedelta(minutes=40)  # during the 00:30 slot
    for slot in range(3):
        slot_time = start + timedelta(minutes=30 * slot)
        save_snapshot(fake_db, slot_time, predicted=0.9, baseline=0.9, made_at=made_at)
        add_reading(slot_time=slot_time, ratio=0.9)
    score = accuracy.score_day(DAY)
    assert score is not None
    assert score["n_slots"] == 2  # 00:30 (still running) and 01:00, not 00:00


def test_nothing_to_score_without_snapshots_or_readings(
    fake_db: mongomock.Database,
) -> None:
    assert accuracy.score_day(DAY) is None
    save_snapshot(
        fake_db, local_midnight_utc(DAY), 0.9, 0.9, made_at=local_midnight_utc(DAY)
    )
    assert accuracy.score_day(DAY) is None
    assert fake_db[accuracy.SCORES].count_documents({}) == 0


def add_score(fake_db: mongomock.Database, day: date, level_accuracy: float) -> None:
    fake_db[accuracy.SCORES].insert_one(
        {
            "date": day.isoformat(),
            "scored_at": datetime.now(UTC),
            "model_version": None,
            "method": "baseline",
            "n_slots": 100,
            "mae_ratio": 0.05,
            "level_accuracy": level_accuracy,
            "baseline_mae_ratio": 0.07,
            "baseline_level_accuracy": 0.7,
            "per_hotspot": [],
        }
    )


def test_accuracy_endpoint_when_nothing_is_scored(client: TestClient) -> None:
    response = client.get("/api/model/accuracy")
    assert response.status_code == 200
    body = response.json()
    assert body["days"] == []
    assert body["summary"]["days_scored"] == 0
    assert body["first_check_on"] is None


def test_accuracy_endpoint_says_when_the_first_check_is_due(
    client: TestClient, fake_db: mongomock.Database
) -> None:
    for made_on in ("2027-01-21", "2027-01-20"):
        fake_db[accuracy.SNAPSHOTS].insert_one({"made_on": made_on})
    assert client.get("/api/model/accuracy").json()["first_check_on"] == "2027-01-21"


def test_accuracy_endpoint_returns_recent_days_oldest_first(
    client: TestClient, fake_db: mongomock.Database
) -> None:
    for offset, level_accuracy in enumerate([0.8, 0.9, 0.7]):
        add_score(fake_db, DAY + timedelta(days=offset), level_accuracy)
    body = client.get("/api/model/accuracy", params={"days": 2}).json()
    assert [d["date"] for d in body["days"]] == ["2027-01-21", "2027-01-22"]
    assert body["summary"]["days_scored"] == 2
    assert body["summary"]["slots_checked"] == 200
    assert body["summary"]["avg_level_accuracy"] == 0.8
    assert body["summary"]["avg_baseline_level_accuracy"] == 0.7
    assert "per_hotspot" not in body["days"][0]


@pytest.mark.parametrize("days", [0, 91, -1])
def test_accuracy_endpoint_refuses_bad_days(client: TestClient, days: int) -> None:
    assert client.get("/api/model/accuracy", params={"days": days}).status_code == 422


def test_daily_run_scores_yesterday_then_saves_today(
    fake_db: mongomock.Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls: list[str] = []
    snapshots = {today_local() - timedelta(days=1)}
    monkeypatch.setattr(accuracy, "has_snapshot", lambda day: day in snapshots)
    monkeypatch.setattr(accuracy, "has_score", lambda day: False)
    monkeypatch.setattr(
        accuracy, "score_day", lambda day: calls.append(f"score {day}") or None
    )

    def snapshot(day: date) -> int:
        calls.append(f"snapshot {day}")
        snapshots.add(day)
        return 48

    monkeypatch.setattr(accuracy, "snapshot_day", snapshot)
    daily_forecasts.run_due()
    today = today_local()
    assert calls == [f"score {today - timedelta(days=1)}", f"snapshot {today}"]

    # the next run that day has nothing to do (yesterday counts as scored now)
    monkeypatch.setattr(accuracy, "has_score", lambda day: True)
    calls.clear()
    daily_forecasts.run_due()
    assert calls == []


def test_run_logs_get_an_expiring_index_replacing_the_old_one(
    fake_db: mongomock.Database,
) -> None:
    fake_db["collection_runs"].create_index("started_at")  # the old plain index
    db.create_indexes()
    db.create_indexes()  # safe to run twice
    for collection, field in (
        ("collection_runs", "started_at"),
        ("tile_runs", "finished_at"),
    ):
        index = fake_db[collection].index_information()[f"{field}_1"]
        assert index["expireAfterSeconds"] == db.RUN_LOG_DAYS * 24 * 60 * 60
    snapshots_ttl = fake_db["forecast_snapshots"].index_information()["made_at_1"]
    assert (
        snapshots_ttl["expireAfterSeconds"]
        == db.SNAPSHOT_RETENTION_DAYS * 24 * 60 * 60
    )


def test_accuracy_summary_weights_days_by_slot_count(
    client: TestClient, fake_db: mongomock.Database
) -> None:
    fake_db[accuracy.SCORES].insert_many(
        [
            {
                "date": "2027-01-20",
                "model_version": "v1",
                "method": "model",
                "n_slots": 100,
                "mae_ratio": 0.2,
                "level_accuracy": 0.5,
                "macro_f1": 0.4,
                "baseline_mae_ratio": 0.2,
                "baseline_level_accuracy": 0.5,
                "baseline_macro_f1": 0.4,
            },
            {
                "date": "2027-01-21",
                "model_version": "v1",
                "method": "model",
                "n_slots": 900,
                "mae_ratio": 0.05,
                "level_accuracy": 0.9,
                "macro_f1": 0.8,
                "baseline_mae_ratio": 0.1,
                "baseline_level_accuracy": 0.7,
                "baseline_macro_f1": 0.6,
            },
        ]
    )
    summary = client.get("/api/model/accuracy").json()["summary"]
    assert summary["slots_checked"] == 1000
    assert summary["avg_level_accuracy"] == 0.86  # (0.5*100 + 0.9*900) / 1000
    assert summary["avg_macro_f1"] == 0.76


def test_daily_run_backfills_missed_outage_day(
    fake_db: mongomock.Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    today = today_local()
    two_days_ago = today - timedelta(days=2)
    yesterday = today - timedelta(days=1)
    snapshots = {two_days_ago, yesterday, today}
    scored = {yesterday}
    calls: list[date] = []
    monkeypatch.setattr(accuracy, "has_snapshot", lambda day: day in snapshots)
    monkeypatch.setattr(accuracy, "has_score", lambda day: day in scored)
    monkeypatch.setattr(accuracy, "score_day", lambda day: calls.append(day) or None)
    daily_forecasts.run_due()
    assert calls == [two_days_ago]
