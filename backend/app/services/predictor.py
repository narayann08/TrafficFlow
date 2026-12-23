"""
predictor.py: makes the forecasts. Holds the model in memory and asks it about a day.

Who calls this:  routers/forecast.py, model.py, health.py and admin.py,
                 services/trips.py (planner), services/accuracy.py (daily snapshot)
Why it exists:   keeps "which model is in use" and "how to forecast a day" in one place.

A forecast is made in four steps (forecast_day):
    1. list the 48 half hours of that day
    2. add the weather forecast and turn them into model inputs (build_features)
    3. ask the model: 48 ratios
    4. turn each ratio into a level, and add the notes

Which model answers (load_forecaster), called the "method":
    "model"      a machine learning model won the last comparison
    "baseline"   none did, or nothing is trained yet: the plain average of the last 28
                 days, worked out again every day so that it includes yesterday
    "none"       under 3 days of data: no forecast (the API answers 409)
"""

import logging
import threading
from datetime import UTC, date, datetime, timedelta

import numpy as np
import pandas as pd

from app.config import settings
from app.db import get_db
from app.errors import ApiError
from app.levels import ratio_to_level
from app.ml import model_store
from app.ml.baseline import HISTORY_DAYS, BaselineModel
from app.ml.dataset import (
    READINGS,
    days_with_data,
    load_training_data,
    local_midnight_utc,
)
from app.ml.features import build_features
from app.ml.models import MODEL_LABELS, predict
from app.services import hints, weather
from app.timeutil import MINUTES_PER_DAY, to_local_hhmm, to_utc_times, today_local

logger = logging.getLogger(__name__)

MIN_FORECAST_DAYS = 3  # fewer days of data: no forecast at all
CHECK_CHAMPION_AFTER = timedelta(minutes=10)
FORECAST_DAYS_AHEAD = 6  # today + 6 days (the weather forecast covers 7)


# --- Which model is in use ------------------------------------------------------------

# Kept in memory, because loading a model from the database for every visitor is slow.
# Several requests run at the same time, so it is only touched while holding the lock.
_state: dict = {
    "model": None,
    "card": None,
    "method": "none",
    "days_of_data": 0,
    "loaded_on": None,  # Indian date of the last reload
    "checked_at": None,
}
_lock = threading.Lock()


def fit_fallback_baseline(
    before: date | None = None,
) -> tuple[BaselineModel | None, int]:
    """The average of the 28 days before `before` (default: today), and how many were full.

    Never learns from the day it forecasts, or today's forecast would copy today's
    readings. The model is None with fewer than 3 full days.
    """
    before = before or today_local()
    data = load_training_data(
        first_day=before - timedelta(days=HISTORY_DAYS),
        last_day=before - timedelta(days=1),
    )
    days_of_data = days_with_data(data)
    if days_of_data < MIN_FORECAST_DAYS:
        return None, days_of_data
    model = BaselineModel().fit(build_features(data), data["congestion_ratio"])
    return model, days_of_data


def _is_baseline(card: dict | None) -> bool:
    """True when forecasts come from the plain average (also before any training)."""
    return card is None or card["model_name"] == "baseline"


def load_forecaster(
    before: date | None = None,
) -> tuple[object | None, dict | None, str, int]:
    """(model, the champion's card, method, days of data) to forecast `before` (default: today)."""
    model, card = model_store.load_champion()
    if not _is_baseline(card):
        return model, card, "model", card["training_data"].get("days", 0)

    # The saved baseline stopped learning on its training day, so work it out again.
    fresh, days_of_data = fit_fallback_baseline(before)
    if fresh is not None:
        return fresh, card, "baseline", days_of_data
    # Too few recent readings for that: the saved file is better than nothing.
    if card is not None:
        return model, card, "baseline", card["training_data"].get("days", 0)
    return None, None, "none", days_of_data


def reload() -> dict:
    """Load the model from the database into memory. Returns status()."""
    with _lock:
        _load()
    return status()


def _load() -> None:
    """The loading itself. Only call it while holding the lock."""
    model, card, method, days_of_data = load_forecaster()
    _state.update(
        model=model,
        card=card,
        method=method,
        days_of_data=days_of_data,
        loaded_on=today_local(),
        checked_at=datetime.now(UTC),
    )
    version = card["version"] if card else None
    logger.info("Predictor loaded: method=%s version=%s", method, version)


def ensure_current() -> None:
    """Every 10 minutes: reload if there is a new champion, or a new day for the baseline.

    So a new model goes live without restarting the server. `checked_at` is only set
    after a check that worked, so after a database outage the next request tries again.
    """
    now = datetime.now(UTC)
    with _lock:
        checked_at = _state["checked_at"]
        if checked_at and now - checked_at < CHECK_CHAMPION_AFTER:
            return
        loaded_version = _state["card"]["version"] if _state["card"] else None
        loaded_on = _state["loaded_on"]

    card = model_store.champion_card()
    is_new_champion = (card["version"] if card else None) != loaded_version
    is_old_baseline = _is_baseline(card) and loaded_on != today_local()
    with _lock:
        if _state["checked_at"] != checked_at:
            return  # another visitor's request did it while this one waited
        if is_new_champion or is_old_baseline:
            _load()
        else:
            _state["checked_at"] = now


def _read_state() -> tuple[object | None, dict | None, dict]:
    """(model, card, status), read together so that a reload in between can't mix two models."""
    with _lock:
        model, card = _state["model"], _state["card"]
        info = {
            "method": _state["method"],
            "model_version": None,
            "model_name": None,
            "trained_at": None,
            "days_of_data": _state["days_of_data"],
        }
    if card:
        name = card["model_name"]
        info.update(
            model_version=card["version"],
            model_name=MODEL_LABELS.get(name, name),
            trained_at=card["created_at"],
        )
    return model, card, info


def status() -> dict:
    """What is in use right now (the `model` block of /api/health and every forecast)."""
    return _read_state()[2]


def current_model() -> object | None:
    """The model in memory."""
    return _read_state()[0]


def require_forecasts() -> tuple[object, dict | None, dict]:
    """(model, card, status), or stop with 409 when there is too little data to forecast."""
    ensure_current()
    model, card, info = _read_state()
    if info["method"] == "none" or model is None:
        raise ApiError(
            409,
            "NOT_ENOUGH_DATA",
            f"Forecasts start after {MIN_FORECAST_DAYS} days of collected data.",
        )
    return model, card, info


# --- Forecasting one day --------------------------------------------------------------


def forecast_day(hotspot_id: str, local_date: date) -> dict:
    """The forecast of one junction for one day: 48 half hours, each with ratio and level."""
    model, card, info = require_forecasts()
    slots, features = day_features(hotspot_id, local_date)  # steps 1 and 2
    ratios = predict(model, features)  # step 3
    actual = actual_ratios(hotspot_id, local_date)
    slot_rows = [  # step 4
        {
            "slot_time": slot,
            "local_time": to_local_hhmm(slot),
            "predicted_ratio": round(float(ratio), 3),
            "level": ratio_to_level(float(ratio)),
            "actual_ratio": actual.get(slot),  # already measured (today only)
        }
        for slot, ratio in zip(slots, ratios, strict=True)
    ]
    return {
        "hotspot_id": hotspot_id,
        "date": local_date.isoformat(),
        "generated_at": datetime.now(UTC),
        **info,
        "slots": slot_rows,
        "busiest": hints.busiest_window(slot_rows),
        "hints": hints.make_hints(
            hotspot_id, local_date, features, slot_rows, model, card
        ),
    }


def predict_ratios(model: object, hotspot_id: str, local_date: date) -> np.ndarray:
    """Just the 48 ratios of one day, from any model (used for the daily snapshot)."""
    _, features = day_features(hotspot_id, local_date)
    return predict(model, features)


def day_features(
    hotspot_id: str, local_date: date
) -> tuple[list[datetime], pd.DataFrame]:
    """The half hours of one day, and the model inputs for them."""
    slots = make_slots(local_date)
    rows = pd.DataFrame(
        {"hotspot_id": hotspot_id, "slot_time": pd.to_datetime(slots, utc=True)}
    )
    return slots, build_features(attach_weather_forecast(rows))


def make_slots(local_date: date) -> list[datetime]:
    """When each half hour of one Indian calendar day starts (48 times, in UTC)."""
    start = local_midnight_utc(local_date)
    step = settings.collect_interval_min
    return [start + timedelta(minutes=m) for m in range(0, MINUTES_PER_DAY, step)]


def attach_weather_forecast(rows: pd.DataFrame) -> pd.DataFrame:
    """Add rain_mm and temperature_c from the hourly forecast (unknown = empty).

    Open-Meteo's rain at 12:00 is what falls from 11:00 to 12:00, so the half hours
    11:00 and 11:30 both belong to the 12:00 row: round up to the next full hour.
    """
    hours = weather.get_hourly_forecast()
    if hours.empty:
        return rows.assign(rain_mm=np.nan, temperature_c=np.nan)
    just_after = to_utc_times(rows["slot_time"]) + pd.Timedelta(seconds=1)
    rows = rows.assign(hour_time=just_after.dt.ceil("h"))
    hours = hours.assign(hour_time=to_utc_times(hours["hour_time"]))
    return rows.merge(hours, on="hour_time", how="left").drop(columns="hour_time")


def actual_ratios(hotspot_id: str, local_date: date) -> dict[datetime, float]:
    """The readings already collected for that day, by slot time (none for future days)."""
    if local_date > today_local():
        return {}
    start = local_midnight_utc(local_date)
    cursor = get_db()[READINGS].find(
        {
            "hotspot_id": hotspot_id,
            "slot_time": {"$gte": start, "$lt": start + timedelta(days=1)},
        },
        {"_id": 0, "slot_time": 1, "congestion_ratio": 1},
    )
    return {
        row["slot_time"].replace(tzinfo=UTC): row["congestion_ratio"] for row in cursor
    }


def check_date(local_date: date) -> None:
    """Forecasts exist for today and the next 6 days; anything else is refused."""
    today = today_local()
    last = today + timedelta(days=FORECAST_DAYS_AHEAD)
    if not today <= local_date <= last:
        raise ApiError(400, "DATE_OUT_OF_RANGE", f"Pick a date from {today} to {last}.")
