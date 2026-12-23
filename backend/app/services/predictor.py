"""
predictor.py: makes forecasts with the champion model, or with the baseline before one exists.

Who calls this:  routers/forecast.py, routers/model.py, routers/health.py,
                 routers/admin.py (reload), scripts/snapshot_forecasts.py
Why it exists:   keeps "which model is loaded" and "how to forecast a day" in one place.

What is served:
  - a machine learning champion trained by scripts/train_models.py (method "model");
  - when the plain average won that comparison, or nothing is trained yet: the
    baseline fitted on the last 28 days, from 3 days of data on (method "baseline",
    refitted each new day so it learns from yesterday too);
  - with less data: nothing (method "none", the API answers 409 NOT_ENOUGH_DATA).
A new champion is picked up within 10 minutes, without restarting the server.
"""

import logging
import threading
from datetime import UTC, date, datetime, timedelta
from itertools import pairwise

import numpy as np
import pandas as pd

from app.config import settings
from app.db import get_db
from app.errors import ApiError
from app.hotspots import get_hotspot
from app.levels import ratio_to_level
from app.ml import model_store
from app.ml.baseline import (
    EVERYWHERE,
    JUNCTION,
    SAME_DAY_TYPE,
    BaselineModel,
    day_types,
)
from app.ml.dataset import (
    READINGS,
    days_with_data,
    load_training_data,
    local_midnight_utc,
)
from app.ml.features import RAIN_THRESHOLD_MM, build_features
from app.ml.train import MODEL_LABELS
from app.services import days, slow_times, weather
from app.timeutil import to_local_hhmm, today_local

logger = logging.getLogger(__name__)

MIN_FORECAST_DAYS = 3  # fewer days of data: no forecast at all
FALLBACK_DAYS = 28  # the baseline learns from this many recent days
CHECK_CHAMPION_AFTER = timedelta(minutes=10)
FORECAST_DAYS_AHEAD = 6  # today + 6 days (the weather forecast covers 7)
MAX_HINTS = 3
BUSY_WINDOW_SLOTS = 4  # 2 hours of 30-minute slots
MIN_HISTORY_DAYS = 3  # fewer days of the same type: the forecast is called rough
DAY_TYPE_NAMES = {  # (one, many) for the hints
    "weekday": ("weekday", "weekdays"),
    "saturday": ("Saturday", "Saturdays"),
    "sunday_or_holiday": ("Sunday or holiday", "Sundays or holidays"),
}

_state: dict = {
    "model": None,
    "card": None,
    "method": "none",
    "days_of_data": 0,
    "loaded_on": None,  # IST date of the last reload
    "checked_at": None,
}
_lock = threading.Lock()


def fit_fallback_baseline(
    before: date | None = None,
) -> tuple[BaselineModel | None, int]:
    """The baseline fitted on the 28 complete days before `before` (default: today, IST).

    Never learns from the day it forecasts, so today's forecast can't copy today's
    readings. Returns (model, days of data); the model is None with fewer than 3 days.
    """
    before = before or today_local()
    data = load_training_data(
        first_day=before - timedelta(days=FALLBACK_DAYS),
        last_day=before - timedelta(days=1),
    )
    full_days = days_with_data(data)
    if full_days < MIN_FORECAST_DAYS:
        return None, full_days
    model = BaselineModel().fit(build_features(data), data["congestion_ratio"])
    return model, full_days


def _learns_daily(card: dict | None) -> bool:
    """True when forecasts come from the baseline: it is refitted on every new day."""
    return card is None or card["model_name"] == "baseline"


def load_forecaster(
    before: date | None = None,
) -> tuple[object | None, dict | None, str, int]:
    """(model, champion's card, method, days of data) to forecast `before` with (default: today).

    A baseline champion's saved file stopped learning on its training day, so its
    card is kept but the baseline is fitted again. The file is used only when there
    are too few recent readings for that.
    """
    model, card = model_store.load_champion()
    if _learns_daily(card):
        fresh, days_of_data = fit_fallback_baseline(before)
        if fresh is not None or card is None:
            return fresh, card, "baseline" if fresh is not None else "none", days_of_data
    method = "baseline" if _learns_daily(card) else "model"
    return model, card, method, card["training_data"].get("days", 0)


def reload() -> dict:
    """(Re)load what makes the forecasts from MongoDB. Returns status()."""
    with _lock:
        model, card, method, days_of_data = load_forecaster()
        now = datetime.now(UTC)
        _state.update(
            model=model,
            card=card,
            method=method,
            days_of_data=days_of_data,
            loaded_on=today_local(),
            checked_at=now,
        )
    logger.info(
        "Predictor loaded: method=%s version=%s",
        method,
        card["version"] if card else None,
    )
    return status()


def ensure_current() -> None:
    """Reload if a new champion was saved, or the baseline in use is from an earlier day.

    Only records `checked_at` after a successful check, so a transient database
    outage never locks forecasts out for 10 minutes after MongoDB recovers.
    """
    now = datetime.now(UTC)
    with _lock:
        checked_at = _state["checked_at"]
        if checked_at and now - checked_at < CHECK_CHAMPION_AFTER:
            return
        loaded_version = _state["card"]["version"] if _state["card"] else None
        loaded_on = _state["loaded_on"]
    card = model_store.champion_card()
    current_version = card["version"] if card else None
    baseline_is_old = _learns_daily(card) and loaded_on != today_local()
    if current_version != loaded_version or baseline_is_old:
        reload()
    else:
        with _lock:
            _state["checked_at"] = now


def _snapshot_state() -> tuple[object | None, dict | None, dict]:
    """Read (model, card, status_dict) atomically so a mid-request reload can't mix versions."""
    with _lock:
        card = _state["card"]
        info = {
            "method": _state["method"],
            "model_version": card["version"] if card else None,
            "model_name": (
                MODEL_LABELS.get(card["model_name"], card["model_name"])
                if card
                else None
            ),
            "trained_at": card["created_at"] if card else None,
            "days_of_data": _state["days_of_data"],
        }
        return _state["model"], card, info


def status() -> dict:
    """What is loaded right now (the `model` block of /api/health and every forecast)."""
    return _snapshot_state()[2]


def current_model() -> object | None:
    """The loaded model (for scripts that must not touch _state directly)."""
    return _snapshot_state()[0]


def make_slots(local_date: date) -> list[datetime]:
    """All slot start times (UTC) of one IST calendar day: 48 with 30-minute collection."""
    start = local_midnight_utc(local_date)
    count = 24 * 60 // settings.collect_interval_min
    return [
        start + timedelta(minutes=i * settings.collect_interval_min)
        for i in range(count)
    ]


def attach_weather_forecast(rows: pd.DataFrame) -> pd.DataFrame:
    """Add rain_mm and temperature_c from the hourly forecast (missing = filled later).

    Open-Meteo's hourly precipitation at timestamp T is the sum over (T - 1h, T],
    so slot 11:00..11:30 and slot 11:30..12:00 both fall inside the 12:00 hour.
    """
    hours = weather.get_hourly_forecast()
    rows = rows.copy()
    slot_times = pd.to_datetime(rows["slot_time"], utc=True)
    rows["hour_time"] = (
        (slot_times + pd.Timedelta(seconds=1)).dt.ceil("h").dt.as_unit("us")
    )
    if hours.empty:
        rows["rain_mm"], rows["temperature_c"] = np.nan, np.nan
        return rows.drop(columns="hour_time")
    hours = hours.assign(hour_time=hours["hour_time"].dt.as_unit("us"))
    merged = rows.merge(hours, on="hour_time", how="left")
    merged.index = rows.index
    return merged.drop(columns="hour_time")


def day_features(
    hotspot_id: str, local_date: date
) -> tuple[list[datetime], pd.DataFrame]:
    """Slot times and model inputs for one junction and IST day."""
    slots = make_slots(local_date)
    rows = pd.DataFrame(
        {"hotspot_id": hotspot_id, "slot_time": pd.to_datetime(slots, utc=True)}
    )
    return slots, build_features(attach_weather_forecast(rows))


def predict_ratios(model: object, hotspot_id: str, local_date: date) -> np.ndarray:
    """Predicted ratio (0..1) for every slot of one IST day, with any model."""
    _, features = day_features(hotspot_id, local_date)
    return np.clip(np.asarray(model.predict(features), dtype=float), 0.0, 1.0)


def actual_ratios(hotspot_id: str, local_date: date) -> dict[datetime, float]:
    """The readings already collected for that day, by slot time (skipped for future days)."""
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
    """Forecasts exist for today .. today + 6 (IST)."""
    today = today_local()
    if not today <= local_date <= today + timedelta(days=FORECAST_DAYS_AHEAD):
        raise ApiError(
            400,
            "DATE_OUT_OF_RANGE",
            f"Pick a date from {today} to {today + timedelta(days=FORECAST_DAYS_AHEAD)}.",
        )


def require_forecasts() -> tuple[object, dict | None, dict]:
    """Stop with 409 when there is no model and too little data for the baseline."""
    ensure_current()
    model, card, info = _snapshot_state()
    if info["method"] == "none" or model is None:
        raise ApiError(
            409,
            "NOT_ENOUGH_DATA",
            f"Forecasts start after {MIN_FORECAST_DAYS} days of collected data.",
        )
    return model, card, info


def forecast_day(hotspot_id: str, local_date: date) -> dict:
    """Predicted ratio + level for every slot of one day, with the readings so far."""
    model, card, info = require_forecasts()
    slots, features = day_features(hotspot_id, local_date)
    ratios = np.clip(np.asarray(model.predict(features), dtype=float), 0.0, 1.0)
    actual = actual_ratios(hotspot_id, local_date)
    slot_rows = [
        {
            "slot_time": slot,
            "local_time": to_local_hhmm(slot),
            "predicted_ratio": round(float(ratio), 3),
            "level": ratio_to_level(float(ratio)),
            "actual_ratio": actual.get(slot),
        }
        for slot, ratio in zip(slots, ratios, strict=True)
    ]
    return {
        "hotspot_id": hotspot_id,
        "date": local_date.isoformat(),
        "generated_at": datetime.now(UTC),
        **info,
        "slots": slot_rows,
        "busiest": busiest_window(slot_rows),
        "hints": make_hints(
            hotspot_id, local_date, features, slot_rows, model=model, card=card
        ),
    }


def clock_parts(minutes: int) -> tuple[str, str]:
    """1050 -> ('5:30', 'pm'), 1080 -> ('6', 'pm'), 0 -> ('12', 'am'): the way people say times."""
    hours, mins = minutes // 60 % 24, minutes % 60
    hour12 = hours % 12 or 12
    return (f"{hour12}:{mins:02d}" if mins else str(hour12)), (
        "am" if hours < 12 else "pm"
    )


def time_range(start: str, slots_long: int) -> str:
    """'17:00' and 4 slots -> '5–7 pm'; '11:00' and 4 -> '11 am–1 pm'; '22:00' and 4 -> '10 pm–midnight'."""
    begin = to_minutes(start)
    end = begin + slots_long * settings.collect_interval_min
    first, first_half = clock_parts(begin)
    if end >= 24 * 60:
        return f"{first} {first_half}–midnight"
    last, last_half = clock_parts(end)
    if first_half == last_half:
        return f"{first}–{last} {last_half}"
    return f"{first} {first_half}–{last} {last_half}"


def rain_hint(features: pd.DataFrame, slots: list[dict]) -> str | None:
    """'Rain expected 5–7 pm ...' when any slot has at least 0.5 mm of rain.

    Dry hours in between are left out ('6–7 am and 5–7 pm')."""
    rainy = [
        slot["local_time"]
        for slot, rain in zip(slots, features["rain_mm"], strict=True)
        if rain >= RAIN_THRESHOLD_MM
    ]
    if not rainy:
        return None
    return f"Rain expected {slot_ranges(rainy)}. Roads usually slow down in rain."


def to_minutes(hhmm: str) -> int:
    """'17:30' -> 1050."""
    hours, minutes = map(int, hhmm.split(":"))
    return hours * 60 + minutes


def busiest_window(slots: list[dict]) -> str | None:
    """The 2-hour window with the lowest average forecast ratio, as '6–8 pm'.

    None when even that window flows freely: there is no busy time to name."""
    ratios = [slot["predicted_ratio"] for slot in slots]
    averages = [
        sum(ratios[i : i + BUSY_WINDOW_SLOTS]) / BUSY_WINDOW_SLOTS
        for i in range(len(ratios) - BUSY_WINDOW_SLOTS + 1)
    ]
    worst = int(np.argmin(averages))
    if ratio_to_level(averages[worst]) == "low":
        return None
    return time_range(slots[worst]["local_time"], BUSY_WINDOW_SLOTS)


def slot_ranges(times: list[str]) -> str:
    """['00:00', '00:30', '06:00'] -> '12–1 am and 6–6:30 am' (at most 2 ranges)."""
    runs: list[list[str]] = []
    for hhmm in times:
        if runs and to_minutes(hhmm) - to_minutes(runs[-1][-1]) == (
            settings.collect_interval_min
        ):
            runs[-1].append(hhmm)
        else:
            runs.append([hhmm])
    text = " and ".join(time_range(run[0], len(run)) for run in runs[:2])
    return text + (" and other hours" if len(runs) > 2 else "")


def history_hint(
    features: pd.DataFrame,
    slots: list[dict],
    *,
    model: object | None = None,
    card: dict | None = None,
) -> str | None:
    """Says so when the forecast rests on little or no history of this kind of day.

    The baseline knows exactly which slots fell back; for an ML model, the card
    says how many days of each type it learned from.
    """
    if model is None and card is None:
        model, card, _ = _snapshot_state()
    day_type = day_types(features["day_of_week"][:1], features["is_holiday"][:1])[0]
    one, many = DAY_TYPE_NAMES[day_type]
    if isinstance(model, BaselineModel):
        sources = model.sources(features)
        if any(source in (JUNCTION, EVERYWHERE) for source in sources):
            return "This junction has few readings so far, so this forecast is rough."
        fell_back = [
            slot["local_time"]
            for slot, source in zip(slots, sources, strict=True)
            if source != SAME_DAY_TYPE
        ]
        if len(fell_back) == len(slots):
            return f"No {many} in the history yet, so this is the average of all days."
        if fell_back:
            return (
                f"Earlier {many} haven't been recorded for "
                f"{slot_ranges(fell_back)} yet, so those hours use all days."
            )
        # Median rather than min, so one single missed 3 am slot doesn't mark the whole day rough.
        days_seen = int(np.median(model.days_behind(features)))
    elif card is not None:
        days_seen = card["training_data"].get("days_by_type", {}).get(day_type)
        if days_seen is None:  # a card from before days were counted by type
            return None
    else:
        return None
    if days_seen >= MIN_HISTORY_DAYS:
        return None
    return (
        f"Based on only {days_seen} {one if days_seen == 1 else many} so far, "
        "so this forecast is rough."
    )


def slow_hint(hotspot_id: str, local_date: date) -> str | None:
    """'Slow for part of 6–8 pm on 5 of the last 7 weekdays. ...': what the average hides."""
    windows = slow_times.slow_windows(hotspot_id, local_date, today_local())
    if not windows:
        return None
    _, many = DAY_TYPE_NAMES[slow_times.kind_of_day(local_date)]
    parts = []
    for window in windows:
        start = window["first_slot"] * settings.collect_interval_min
        when = time_range(f"{start // 60:02d}:{start % 60:02d}", window["slots_long"])
        every_day = window["slow_days"] == window["days"]
        if parts and window["days"] == windows[0]["days"]:
            of_days = "all of them" if every_day else f"{window['slow_days']} of them"
        elif every_day:
            of_days = f"each of the last {window['days']} {many}"
        else:
            of_days = f"{window['slow_days']} of the last {window['days']} {many}"
        parts.append(f"for part of {when} on {of_days}")
    return f"Slow {' and '.join(parts)}. Allow extra time then."


def make_hints(
    hotspot_id: str,
    local_date: date,
    features: pd.DataFrame,
    slots: list[dict],
    *,
    model: object | None = None,
    card: dict | None = None,
) -> list[str]:
    """Up to 3 short notes, from simple rules on the inputs (not from inside the model).

    Order: the kind of day, how much history there is, hours that were often slow,
    rain. The busiest time is not a note: forecast_day() returns it on its own, for
    the page to show first.
    """
    notes = []
    name = days.special_day_name(local_date)
    # an event brings crowds out even on a holiday, so "lighter" would be wrong
    if days.is_public_holiday(local_date) and not days.event_name(local_date):
        notes.append(f"Public holiday ({name}). Traffic is usually lighter.")
    elif name:
        notes.append(f"Special day: {name}. Traffic can differ from a normal day.")
    for note in (
        history_hint(features, slots, model=model, card=card),
        slow_hint(hotspot_id, local_date),
        rain_hint(features, slots),
    ):
        if note:
            notes.append(note)
    return notes[:MAX_HINTS]


# Reaching the later junctions of a route takes time: they are counted when you get there.
ROAD_DETOUR = 1.3  # roads are about this much longer than the straight line
CITY_SPEED_KMH = 20  # a typical Ahmedabad driving speed, to turn distance into minutes
EARTH_RADIUS_KM = 6371
MIN_ROUTE_RATIO = 0.05  # matches flow_tiles.MIN_RATIO so harmonic travel time stays finite


def route_travel_ratio(ratios: list[float]) -> float:
    """Harmonic travel-time ratio across junctions: jams count for the time they add.

    Matches flow_tiles.travel_time_ratio(): [0.20, 0.95, 0.95] -> 0.42 (slow),
    instead of hiding a jammed bottleneck inside an arithmetic average of 0.70.
    """
    slowdown = sum(1.0 / max(ratio, MIN_ROUTE_RATIO) for ratio in ratios)
    return min(len(ratios) / slowdown, 1.0)


def straight_km(a: dict, b: dict) -> float:
    """Straight-line distance between two junctions (haversine)."""
    lat1, lon1, lat2, lon2 = map(np.radians, (a["lat"], a["lon"], b["lat"], b["lon"]))
    h = (
        np.sin((lat2 - lat1) / 2) ** 2
        + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    )
    return float(2 * EARTH_RADIUS_KM * np.arcsin(np.sqrt(h)))


def arrival_minutes(hotspot_ids: list[str]) -> list[int]:
    """Minutes after leaving the first junction that you reach each one, in route order.

    A rough estimate: the straight line, made longer for the roads' detours, at a
    typical city speed. A junction without coordinates adds no time.
    """
    junctions = [get_hotspot(hotspot_id) for hotspot_id in hotspot_ids]
    minutes, total = [0], 0.0
    for before, after in pairwise(junctions):
        if before and after:
            total += straight_km(before, after) * ROAD_DETOUR / CITY_SPEED_KMH * 60
        minutes.append(round(total))
    return minutes


def ratio_after(slots: list[dict], index: int, minutes: int) -> float:
    """The forecast `minutes` after slot `index`, between the two slots around it.

    Past the last slot of the day it keeps the last value."""
    position = index + minutes / settings.collect_interval_min
    low = min(int(position), len(slots) - 1)
    high = min(low + 1, len(slots) - 1)
    share = position - int(position) if low < len(slots) - 1 else 0.0
    return (1 - share) * slots[low]["predicted_ratio"] + share * slots[high][
        "predicted_ratio"
    ]


def best_time(hotspot_ids: list[str], local_date: date, start: str, end: str) -> dict:
    """The freest and busiest time to leave on a route of 1-3 junctions, in a window.

    For each slot you could leave in, each junction's forecast is read at the time
    you would reach it (see arrival_minutes), and combined by harmonic travel time
    so one jammed bottleneck is not hidden by freer junctions.
    """
    per_hotspot = [forecast_day(h, local_date)["slots"] for h in hotspot_ids]
    arrivals = arrival_minutes(hotspot_ids)
    options = []
    for index, slot in enumerate(per_hotspot[0]):
        local_time = slot["local_time"]
        if start <= local_time < end:  # "HH:MM" strings compare correctly
            ratios = [
                ratio_after(slots, index, minutes)
                for slots, minutes in zip(per_hotspot, arrivals, strict=True)
            ]
            combined = route_travel_ratio(ratios)
            options.append(
                {
                    "local_time": local_time,
                    "average_ratio": round(combined, 3),
                    "level": ratio_to_level(combined),
                }
            )
    # best (freest) first; sorted() keeps time order for equal averages
    ranked = sorted(options, key=lambda option: option["average_ratio"], reverse=True)
    return {
        "date": local_date.isoformat(),
        "hotspots": hotspot_ids,
        "arrival_minutes": arrivals,
        **status(),
        "options": ranked,
        "best": ranked[0],
        "worst": ranked[-1],
    }
