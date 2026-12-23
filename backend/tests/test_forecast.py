"""
test_forecast.py: checks the predictor, the forecast and best-time endpoints,
the model card endpoint and the reload endpoint.

Why it exists: forecasts must use Indian days (48 slots from IST midnight), refuse
bad input with clear errors, and say whether the ML model or the baseline made them.
The model and the weather are faked; nothing calls Open-Meteo or Atlas.
"""

from datetime import UTC, date, datetime, timedelta

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.ml.dataset import local_midnight_utc
from app.routers import admin
from app.services import predictor, weather
from app.timeutil import today_local
from tests.conftest import HOTSPOT_ID


class FakeModel:
    """Predicts a fixed curve: free roads except 0.5 from 18:00 to 20:00 IST."""

    def predict(self, features: pd.DataFrame) -> np.ndarray:
        minutes = features["minute_of_day"].to_numpy()
        return np.where((minutes >= 18 * 60) & (minutes < 20 * 60), 0.5, 0.95)


@pytest.fixture
def loaded(fake_db: object, monkeypatch: pytest.MonkeyPatch) -> None:
    """A loaded fake model, no weather, and no champion check for 10 minutes."""
    monkeypatch.setitem(predictor._state, "model", FakeModel())
    monkeypatch.setitem(predictor._state, "method", "baseline")
    monkeypatch.setitem(predictor._state, "card", None)
    monkeypatch.setitem(predictor._state, "days_of_data", 5)
    monkeypatch.setitem(predictor._state, "checked_at", datetime.now(UTC))
    monkeypatch.setattr(
        weather,
        "get_hourly_forecast",
        lambda: pd.DataFrame(columns=weather.FORECAST_COLUMNS),
    )


def test_slots_start_at_ist_midnight() -> None:
    slots = predictor.make_slots(date(2027, 1, 21))
    assert len(slots) == 48
    assert slots[0] == datetime(2027, 1, 20, 18, 30, tzinfo=UTC)
    assert slots[-1] == datetime(2027, 1, 21, 18, 0, tzinfo=UTC)


def test_forecast_day_has_48_slots_levels_and_readings(
    loaded: None, add_reading: object
) -> None:
    today = today_local()
    first_slot = local_midnight_utc(today)
    add_reading(slot_time=first_slot, ratio=0.42, level="high")
    body = predictor.forecast_day(HOTSPOT_ID, today)
    slots = body["slots"]
    assert len(slots) == 48
    assert slots[0]["local_time"] == "00:00"
    assert slots[0]["actual_ratio"] == 0.42
    assert slots[1]["actual_ratio"] is None
    evening = next(s for s in slots if s["local_time"] == "18:30")
    assert (evening["predicted_ratio"], evening["level"]) == (0.5, "high")
    assert slots[0]["level"] == "low"
    assert body["method"] == "baseline"
    assert body["busiest"] == "6–8 pm"


def test_hints_mention_rain_and_holidays(
    loaded: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    republic_day = date(2027, 1, 26)
    rainy_hours = pd.DataFrame(
        {
            # Open-Meteo hourly timestamp T covers (T - 1h, T]:
            # 11:00Z = 10:00-11:00Z (3:30-4:30 pm IST), 12:00Z = 11:00-12:00Z (4:30-5:30 pm IST).
            "hour_time": pd.to_datetime(
                ["2027-01-26T11:00Z", "2027-01-26T12:00Z", "2027-01-26T13:00Z"],
                utc=True,
            ),
            "rain_mm": [2.0, 1.0, 0.0],
            "temperature_c": [20.0, 20.0, 20.0],
        }
    )
    monkeypatch.setattr(weather, "get_hourly_forecast", lambda: rainy_hours)
    monkeypatch.setattr(predictor, "actual_ratios", lambda hotspot_id, day: {})
    hints = predictor.forecast_day(HOTSPOT_ID, republic_day)["hints"]
    assert hints[0] == "Public holiday (Republic Day). Traffic is usually lighter."
    assert hints[1] == "Rain expected 3:30–5:30 pm. Roads usually slow down in rain."
    assert len(hints) == 2


def test_a_holiday_with_an_event_is_not_called_lighter(
    loaded: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(predictor, "actual_ratios", lambda hotspot_id, day: {})
    hints = predictor.forecast_day(HOTSPOT_ID, date(2026, 12, 25))["hints"]
    assert hints[0] == (
        "Special day: Christmas and Kankaria Carnival. "
        "Traffic can differ from a normal day."
    )


def test_hints_say_when_history_is_thin(
    loaded: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.ml.baseline import BaselineModel
    from app.ml.features import build_features
    from tests.ml_data import make_rows

    monkeypatch.setattr(predictor, "actual_ratios", lambda hotspot_id, day: {})
    rows = make_rows(date(2026, 12, 14), 7)  # Mon..Sun, one of each
    rows = rows[rows["hotspot_id"] == "paldi-cross-roads"].assign(hotspot_id=HOTSPOT_ID)
    local_hour = rows["slot_time"].dt.tz_convert("Asia/Kolkata").dt.hour
    sunday_from_six = rows[
        (rows["local_date"] < date(2026, 12, 20)) | (local_hour >= 18)
    ]
    baseline = BaselineModel().fit(
        build_features(sunday_from_six), sunday_from_six["congestion_ratio"]
    )
    monkeypatch.setitem(predictor._state, "model", baseline)

    sunday = date(2027, 1, 3)
    hints = predictor.forecast_day(HOTSPOT_ID, sunday)["hints"]
    assert hints[0] == (
        "Earlier Sundays or holidays haven't been recorded for 12 am–6 pm yet, "
        "so those hours use all days."
    )

    saturday = date(2027, 1, 2)
    hints = predictor.forecast_day(HOTSPOT_ID, saturday)["hints"]
    assert hints[0] == "Based on only 1 Saturday so far, so this forecast is rough."

    weekday = date(2027, 1, 4)  # five weekdays seen: no note
    assert predictor.forecast_day(HOTSPOT_ID, weekday)["hints"] == []

    # an ML champion: the card says how many days of each type it learned from
    monkeypatch.setitem(predictor._state, "model", FakeModel())
    monkeypatch.setitem(
        predictor._state,
        "card",
        {
            "version": "v",
            "model_name": "random_forest",
            "created_at": datetime.now(UTC),
            "training_data": {
                "days_by_type": {"weekday": 5, "saturday": 1, "sunday_or_holiday": 2}
            },
        },
    )
    hints = predictor.forecast_day(HOTSPOT_ID, sunday)["hints"]
    assert (
        hints[0]
        == "Based on only 2 Sundays or holidays so far, so this forecast is rough."
    )


def test_rain_hint_leaves_out_dry_hours() -> None:
    slots = [{"local_time": t} for t in ("06:00", "06:30", "07:00", "17:00", "17:30")]
    features = pd.DataFrame({"rain_mm": [1.0, 1.0, 0.0, 0.0, 2.0]})
    assert predictor.rain_hint(features, slots) == (
        "Rain expected 6–7 am and 5:30–6 pm. Roads usually slow down in rain."
    )


def test_slot_ranges_group_neighbouring_half_hours() -> None:
    assert predictor.slot_ranges(["00:00", "00:30", "06:00"]) == (
        "12–1 am and 6–6:30 am"
    )
    assert predictor.slot_ranges(["01:00", "03:00", "05:00"]) == (
        "1–1:30 am and 3–3:30 am and other hours"
    )


def test_free_day_says_so() -> None:
    slots = [
        {"local_time": f"{i // 2:02d}:{30 * (i % 2):02d}", "predicted_ratio": 0.9}
        for i in range(48)
    ]
    assert predictor.busiest_window(slots) is None


def test_best_time_averages_the_route(
    loaded: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fake_day(hotspot_id: str, local_date: date) -> dict:
        ratio = {"a": 0.9, "b": 0.5}[hotspot_id]
        slots = [
            {"local_time": "08:00", "predicted_ratio": ratio},
            {"local_time": "08:30", "predicted_ratio": ratio - 0.4},
            {"local_time": "09:00", "predicted_ratio": ratio + 0.05},
        ]
        return {"slots": slots}

    monkeypatch.setattr(predictor, "forecast_day", fake_day)
    result = predictor.best_time(["a", "b"], today_local(), "08:00", "09:00")
    assert [o["local_time"] for o in result["options"]] == ["08:00", "08:30"]
    # Harmonic travel-time mean: 2 / (1/0.9 + 1/0.5) = 0.643, 2 / (1/0.5 + 1/0.1) = 0.167
    assert result["best"] == {
        "local_time": "08:00",
        "average_ratio": 0.643,
        "level": "normal",
    }
    assert result["worst"]["average_ratio"] == 0.167
    assert result["worst"]["level"] == "heavy"


def test_route_travel_ratio_penalizes_bottlenecks() -> None:
    # A jammed junction (0.20) on a 3-junction route should read slow (~0.42),
    # not moderate (0.70 arithmetic mean).
    assert predictor.route_travel_ratio([0.20, 0.95, 0.95]) == pytest.approx(
        0.422, abs=0.002
    )
    assert predictor.route_travel_ratio([0.65, 0.65, 0.65]) > (
        predictor.route_travel_ratio([0.20, 0.95, 0.95])
    )


def test_arrival_minutes_follow_the_route(monkeypatch: pytest.MonkeyPatch) -> None:
    places = {
        "a": {"lat": 23.0, "lon": 72.5},
        "b": {"lat": 23.0 + 10 / 111.2, "lon": 72.5},  # 10 km north of a
        "c": None,  # unknown: adds no time
    }
    monkeypatch.setattr(predictor, "get_hotspot", places.get)
    # 10 km x 1.3 detour at 20 km/h = 39 min
    assert predictor.arrival_minutes(["a"]) == [0]
    assert predictor.arrival_minutes(["a", "b"]) == [0, 39]
    assert predictor.arrival_minutes(["a", "b", "c"]) == [0, 39, 39]


def test_ratio_after_reads_between_slots() -> None:
    slots = [{"predicted_ratio": r} for r in (0.8, 0.4, 0.6)]
    assert predictor.ratio_after(slots, 0, 0) == 0.8
    assert predictor.ratio_after(slots, 0, 15) == pytest.approx(0.6)  # halfway to 0.4
    assert predictor.ratio_after(slots, 1, 30) == pytest.approx(0.6)
    assert predictor.ratio_after(slots, 2, 45) == 0.6  # past the end: the last value


def test_best_time_counts_a_later_junction_when_you_reach_it(
    loaded: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fake_day(hotspot_id: str, local_date: date) -> dict:
        # b is jammed at 08:30 only; a is the same all morning
        ratios = {"a": [0.8, 0.8, 0.8], "b": [0.8, 0.2, 0.8]}[hotspot_id]
        times = ["08:00", "08:30", "09:00"]
        return {
            "slots": [
                {"local_time": t, "predicted_ratio": r}
                for t, r in zip(times, ratios, strict=True)
            ]
        }

    monkeypatch.setattr(predictor, "forecast_day", fake_day)
    monkeypatch.setattr(predictor, "arrival_minutes", lambda ids: [0, 30])
    result = predictor.best_time(["a", "b"], today_local(), "08:00", "09:00")
    # leaving at 08:00 reaches b at 08:30, in its jam; leaving at 08:30 reaches it at 09:00
    assert result["worst"]["local_time"] == "08:00"
    assert result["best"]["local_time"] == "08:30"
    assert result["arrival_minutes"] == [0, 30]


def test_forecast_endpoint(client: TestClient, loaded: None) -> None:
    body = client.get(f"/api/forecast/{HOTSPOT_ID}").json()
    assert body["date"] == today_local().isoformat()
    assert len(body["slots"]) == 48
    assert body["slots"][0]["slot_time"].endswith("Z")


@pytest.mark.parametrize(
    ("path", "code"),
    [
        (f"/api/forecast/{HOTSPOT_ID}?date=2020-01-01", "DATE_OUT_OF_RANGE"),
        (f"/api/forecast/{HOTSPOT_ID}?date=tomorrow", "INVALID_PARAMETER"),
        ("/api/forecast/best-time?hotspots=nowhere", "INVALID_PARAMETER"),
        ("/api/forecast/best-time?hotspots=a,b,c,d", "INVALID_PARAMETER"),
        (
            f"/api/forecast/best-time?hotspots={HOTSPOT_ID}&from=10:00&to=09:00",
            "INVALID_PARAMETER",
        ),
        (
            f"/api/forecast/best-time?hotspots={HOTSPOT_ID}&from=10:15",
            "INVALID_PARAMETER",
        ),
    ],
)
def test_bad_input_is_refused(
    client: TestClient, loaded: None, path: str, code: str
) -> None:
    response = client.get(path)
    assert response.status_code == 400
    assert response.json()["error"]["code"] == code


def test_best_time_endpoint_is_not_a_hotspot(client: TestClient, loaded: None) -> None:
    tomorrow = (today_local() + timedelta(days=1)).isoformat()
    response = client.get(
        f"/api/forecast/best-time?hotspots={HOTSPOT_ID},iskcon-cross-roads"
        f"&date={tomorrow}&from=17:00&to=24:00"
    )
    assert response.status_code == 200
    body = response.json()
    assert len(body["options"]) == 14  # 17:00 .. 23:30
    assert body["worst"]["level"] == "high"


def test_unknown_hotspot_is_404(client: TestClient, loaded: None) -> None:
    response = client.get("/api/forecast/does-not-exist")
    assert response.status_code == 404


def test_no_data_means_409(
    client: TestClient, loaded: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setitem(predictor._state, "method", "none")
    response = client.get(f"/api/forecast/{HOTSPOT_ID}")
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "NOT_ENOUGH_DATA"


def test_fallback_needs_three_days_and_skips_today(
    fake_db: object, add_reading: object
) -> None:
    midnight = local_midnight_utc(today_local())
    for slot in range(1, 48 * 2 + 1):  # 2 complete days before today
        add_reading(slot_time=midnight - timedelta(minutes=30 * slot))
    model, days_of_data = predictor.fit_fallback_baseline()
    assert (model, days_of_data) == (None, 2)

    for slot in range(48 * 2 + 1, 48 * 3 + 1):  # a 3rd day
        add_reading(slot_time=midnight - timedelta(minutes=30 * slot), ratio=0.6)
    add_reading(slot_time=midnight, ratio=0.1)  # today: must not be learned
    model, days_of_data = predictor.fit_fallback_baseline()
    assert days_of_data == 3
    assert 0.5 <= model.overall_average <= 0.6


def test_model_endpoint_before_training(client: TestClient, loaded: None) -> None:
    body = client.get("/api/model").json()
    assert body["status"] == "collecting_data"
    assert body["champion"] is None
    assert body["min_training_days"] == settings.min_training_days
    assert body["level_thresholds"] == {
        "low": 0.8,
        "normal": 0.6,
        "high": 0.4,
        "heavy": 0.0,
    }


def test_ensure_current_recovers_after_transient_db_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setitem(predictor._state, "checked_at", None)
    monkeypatch.setitem(predictor._state, "card", None)
    monkeypatch.setitem(predictor._state, "method", "none")

    def fail_once() -> dict | None:
        raise RuntimeError("transient atlas timeout")

    monkeypatch.setattr(predictor.model_store, "champion_card", fail_once)
    with pytest.raises(RuntimeError):
        predictor.ensure_current()
    # Must NOT cache checked_at on failure, so the very next call retries immediately.
    assert predictor._state["checked_at"] is None

    reloaded = {"called": False}

    def fake_reload() -> dict:
        reloaded["called"] = True
        return predictor.status()

    card = {"version": "v2", "model_name": "random_forest"}
    monkeypatch.setattr(predictor.model_store, "champion_card", lambda: card)
    monkeypatch.setattr(predictor, "reload", fake_reload)
    predictor.ensure_current()
    assert reloaded["called"] is True


def champion(monkeypatch: pytest.MonkeyPatch, model_name: str) -> dict:
    """A saved champion of this kind, whose file is the FakeModel. Returns its card."""
    card = {
        "version": f"2026-12-23-{model_name}",
        "model_name": model_name,
        "created_at": datetime(2026, 12, 23, tzinfo=UTC),
        "training_data": {"days": 9},
    }
    monkeypatch.setattr(
        predictor.model_store, "load_champion", lambda: (FakeModel(), card)
    )
    monkeypatch.setattr(predictor.model_store, "champion_card", lambda: card)
    return card


def fill_days_before_today(add_reading: object, n_days: int, ratio: float) -> None:
    midnight = local_midnight_utc(today_local())
    for slot in range(1, 48 * n_days + 1):
        add_reading(slot_time=midnight - timedelta(minutes=30 * slot), ratio=ratio)


def test_a_baseline_champion_keeps_learning(
    fake_db: object,
    loaded: None,
    add_reading: object,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    card = champion(monkeypatch, "baseline")
    fill_days_before_today(add_reading, 3, ratio=0.6)
    status = predictor.reload()
    # the saved file is not used: the forecast comes from the newest readings
    assert predictor.current_model().overall_average == pytest.approx(0.6)
    assert (status["method"], status["days_of_data"]) == ("baseline", 3)
    assert status["model_version"] == card["version"]


def test_a_baseline_champion_without_recent_readings_uses_its_file(
    fake_db: object, loaded: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    champion(monkeypatch, "baseline")
    status = predictor.reload()
    assert isinstance(predictor.current_model(), FakeModel)
    assert (status["method"], status["days_of_data"]) == ("baseline", 9)


@pytest.mark.parametrize(
    ("model_name", "reloads"), [("baseline", True), ("random_forest", False)]
)
def test_only_the_baseline_is_loaded_again_on_a_new_day(
    monkeypatch: pytest.MonkeyPatch, loaded: None, model_name: str, reloads: bool
) -> None:
    card = champion(monkeypatch, model_name)
    monkeypatch.setitem(predictor._state, "card", card)
    monkeypatch.setitem(predictor._state, "checked_at", None)
    monkeypatch.setitem(
        predictor._state, "loaded_on", today_local() - timedelta(days=1)
    )
    calls = []
    monkeypatch.setattr(predictor, "reload", lambda: calls.append(1))
    predictor.ensure_current()
    assert bool(calls) is reloads


def test_model_endpoint_shows_the_card(
    client: TestClient, loaded: None, fake_db: object
) -> None:
    score = {"mae_ratio": 0.05, "level_accuracy": 0.8, "macro_f1": 0.5}
    fake_db["model_registry"].insert_one(
        {
            "version": "2027-01-17-gradient_boosting",
            "model_name": "gradient_boosting",
            "created_at": datetime(2027, 1, 17, tzinfo=UTC),
            "is_champion": True,
            "training_data": {
                "from": "2026-12-14",
                "to": "2027-01-16",
                "days": 34,
                "train_days": 27,
                "test_days": 7,
                "test_from": "2027-01-10",
                "rows": 65000,
                "hotspots": 40,
            },
            "comparison": [
                {"name": "baseline", **score, "vs_baseline_pct": 0.0},
                {
                    "name": "gradient_boosting",
                    **score,
                    "vs_baseline_pct": 12.5,
                    "best_params": {},
                },
            ],
            "feature_importance": [{"feature": "minute_of_day", "importance": 0.04}],
            "confusion_matrix": [[1, 0, 0, 0]] * 4,
            "notes": "First training",
        }
    )
    body = client.get("/api/model").json()
    assert body["status"] == "ready"
    assert body["champion"]["label"] == "Gradient Boosting"
    assert body["champion"]["training_data"]["from"] == "2026-12-14"
    assert body["comparison"][1]["vs_baseline_pct"] == 12.5
    assert "best_params" not in body["comparison"][1]


def test_model_endpoint_serves_a_card_from_training(
    client: TestClient, loaded: None, fake_db: object
) -> None:
    from app.ml.train import build_card, pick_and_refit, train_and_compare
    from tests.ml_data import make_rows

    rows = make_rows(date(2026, 12, 14), 9)
    run = train_and_compare(rows, quick=True)
    name, _ = pick_and_refit(run, rows)
    card = build_card(name, run, rows)
    fake_db["model_registry"].insert_one(
        {**card, "version": f"2026-12-23-{name}", "is_champion": True}
    )
    body = client.get("/api/model").json()
    assert body["champion"]["training_data"]["test_windows"] == 5
    assert body["champion"]["training_data"]["train_days"] == 4
    knn = next(score for score in body["comparison"] if score["name"] == "knn")
    assert len(knn["per_window"]) == 5
    assert knn["per_window"][0]["from"] == "2026-12-18"
    assert 0 <= knn["windows_beaten"] <= 5
    assert knn["mae_ratio_std"] >= 0
    baseline = body["comparison"][0]
    assert baseline["name"] == "baseline" and baseline["windows_beaten"] is None


def test_reload_needs_the_token(
    client: TestClient, loaded: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(admin.settings, "admin_token", "right-token")
    monkeypatch.setattr(
        predictor, "reload", lambda: {"model_version": None, "method": "baseline"}
    )
    wrong = client.post("/api/admin/reload-model", headers={"X-Admin-Token": "nope"})
    assert wrong.status_code == 401
    not_english = client.post(
        "/api/admin/reload-model", headers={"X-Admin-Token": "é".encode("latin-1")}
    )
    assert not_english.status_code == 401  # and not a crash
    right = client.post(
        "/api/admin/reload-model", headers={"X-Admin-Token": "right-token"}
    )
    assert right.json() == {"reloaded": True, "version": None, "method": "baseline"}


def test_time_range_reads_like_people_say_times() -> None:
    assert predictor.time_range("17:00", 4) == "5–7 pm"
    assert predictor.time_range("11:00", 4) == "11 am–1 pm"
    assert predictor.time_range("22:00", 4) == "10 pm–midnight"
    assert predictor.time_range("12:30", 1) == "12:30–1 pm"
