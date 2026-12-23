"""
accuracy.py: "were we right?" Saves each day's forecasts before they can be checked,
then scores them against the real readings once the day is over.

    just after midnight:  snapshot_day(today)      -> forecast_snapshots
    the next night:       score_day(yesterday)     -> forecast_scores
    on the website:       get_recent_scores(days)

Who calls this:  scripts/daily_forecasts.py (every collection run, does work once a day),
                 routers/model.py (GET /api/model/accuracy).
Why it exists:   accuracy measured once at training time is a promise; measured every
                 day on days no model has seen, it is proof. The baseline's guess is
                 saved next to the forecast, so the two can always be compared.
"""

import logging
from datetime import UTC, date, datetime, timedelta

import pandas as pd
from pymongo import UpdateOne

from app.config import settings
from app.db import get_db
from app.hotspots import load_hotspots
from app.levels import ratio_to_level
from app.ml.dataset import READINGS, local_midnight_utc
from app.ml.evaluate import compute_metrics
from app.services import predictor
from app.timeutil import to_local_times, to_utc_times

logger = logging.getLogger(__name__)

SNAPSHOTS = "forecast_snapshots"
SCORES = "forecast_scores"
# IST hours when people need the forecast most: 8-11 am and 5-9 pm. Nights are nearly
# always free flow, so the all-day figure alone makes the forecasts look better than
# they are at the hours that matter.
RUSH_HOURS = (8, 9, 10, 17, 18, 19, 20)


def snapshot_day(local_date: date) -> int:
    """Save one day's forecast and the baseline's guess for every junction. Returns slots saved.

    The baseline learns only from days before `local_date`, and the model never sees
    readings, so neither can peek at the day it forecasts.
    """
    model, card, method, _ = predictor.load_forecaster(before=local_date)
    if model is None:
        logger.info(
            "Fewer than 3 days of data and no champion; nothing to snapshot yet."
        )
        return 0
    baseline_model = model
    if method == "model":  # an ML model forecasts: also ask the average, to compare
        average, _ = predictor.fit_fallback_baseline(before=local_date)
        baseline_model = average if average is not None else model

    made_at = datetime.now(UTC)
    slots = predictor.make_slots(local_date)
    operations = []
    for hotspot in load_hotspots():
        model_ratios = predictor.predict_ratios(model, hotspot["id"], local_date)
        baseline_ratios = predictor.predict_ratios(
            baseline_model, hotspot["id"], local_date
        )
        for slot_time, ratio, guess in zip(
            slots, model_ratios, baseline_ratios, strict=True
        ):
            key = {
                "hotspot_id": hotspot["id"],
                "slot_time": slot_time,
                "made_on": local_date.isoformat(),
            }
            values = {
                "made_at": made_at,
                "model_version": card["version"] if card else None,
                "method": method,
                "predicted_ratio": round(float(ratio), 3),
                "predicted_level": ratio_to_level(float(ratio)),
                "baseline_ratio": round(float(guess), 3),
                "baseline_level": ratio_to_level(float(guess)),
            }
            operations.append(UpdateOne(key, {"$set": values}, upsert=True))
    get_db()[SNAPSHOTS].bulk_write(operations)
    return len(operations)


def load_readings_for_day(local_date: date) -> pd.DataFrame:
    """hotspot_id, slot_time, congestion_ratio of every reading of one IST day."""
    start = local_midnight_utc(local_date)
    rows = list(
        get_db()[READINGS].find(
            {"slot_time": {"$gte": start, "$lt": start + timedelta(days=1)}},
            {"_id": 0, "hotspot_id": 1, "slot_time": 1, "congestion_ratio": 1},
        )
    )
    return pd.DataFrame(rows, columns=["hotspot_id", "slot_time", "congestion_ratio"])


def accuracy_numbers(rows: pd.DataFrame, include_baseline: bool = True) -> dict:
    """Average ratio error, level accuracy and macro-F1 (and the baseline's)."""
    model_metrics = compute_metrics(
        rows["congestion_ratio"].to_numpy(), rows["predicted_ratio"].to_numpy()
    )
    numbers = {
        "n_slots": len(rows),
        "mae_ratio": model_metrics["mae_ratio"],
        "level_accuracy": model_metrics["level_accuracy"],
        "macro_f1": model_metrics["macro_f1"],
    }
    if include_baseline:
        baseline_metrics = compute_metrics(
            rows["congestion_ratio"].to_numpy(), rows["baseline_ratio"].to_numpy()
        )
        numbers["baseline_mae_ratio"] = baseline_metrics["mae_ratio"]
        numbers["baseline_level_accuracy"] = baseline_metrics["level_accuracy"]
        numbers["baseline_macro_f1"] = baseline_metrics["macro_f1"]
    return numbers


def rush_hour_numbers(rows: pd.DataFrame) -> dict:
    """Level accuracy in the rush hours only (None when no rush-hour slot was scored)."""
    rush = rows[to_local_times(rows["slot_time"]).dt.hour.isin(RUSH_HOURS)]
    numbers = accuracy_numbers(rush) if len(rush) else {}
    return {
        "rush_n_slots": len(rush),
        "rush_level_accuracy": numbers.get("level_accuracy"),
        "rush_baseline_level_accuracy": numbers.get("baseline_level_accuracy"),
    }


def match_forecasts_with_readings(local_date: date) -> pd.DataFrame | None:
    """One row per half hour that has both a saved forecast and a reading, or None.

    A missed collection is not a wrong forecast, so it is left out. So is a forecast
    saved after its half hour was over: that would be too easy.
    """
    snapshots = pd.DataFrame(
        list(get_db()[SNAPSHOTS].find({"made_on": local_date.isoformat()}, {"_id": 0}))
    )
    if snapshots.empty:
        logger.info("No forecasts were saved for %s; nothing to score.", local_date)
        return None
    readings = load_readings_for_day(local_date)
    if readings.empty:
        logger.warning("Forecasts exist for %s but no readings.", local_date)
        return None

    snapshots["slot_time"] = to_utc_times(snapshots["slot_time"])
    readings["slot_time"] = to_utc_times(readings["slot_time"])
    slot_end = snapshots["slot_time"] + pd.Timedelta(
        minutes=settings.collect_interval_min
    )
    # a forecast saved at 13:10 only counts from the 13:00 slot on
    snapshots = snapshots[slot_end > to_utc_times(snapshots["made_at"])]
    both = snapshots.merge(readings, on=["hotspot_id", "slot_time"], how="inner")
    if both.empty:
        logger.warning("No slot of %s has both a forecast and a reading.", local_date)
        return None
    return both


def score_day(local_date: date) -> dict | None:
    """Compare the forecasts saved for one day with what really happened, and save the score."""
    both = match_forecasts_with_readings(local_date)
    if both is None:
        return None
    score = {
        "date": local_date.isoformat(),
        "scored_at": datetime.now(UTC),
        "model_version": both["model_version"].iloc[0],
        "method": both["method"].iloc[0],
        **accuracy_numbers(both),
        **rush_hour_numbers(both),
        "per_hotspot": [
            {
                "hotspot_id": hotspot_id,
                **accuracy_numbers(group, include_baseline=False),
            }
            for hotspot_id, group in both.groupby("hotspot_id")
        ],
    }
    get_db()[SCORES].replace_one({"date": score["date"]}, score, upsert=True)
    return score


def _average(
    scores: list[dict], field: str, digits: int = 3, weight: str = "n_slots"
) -> float | None:
    """The average of one score over several days, or None if no day has it.

    A day with more checked half hours counts more (a weighted average).
    """
    days = [score for score in scores if score.get(field) is not None]
    total = sum(day[weight] for day in days)
    if not total:
        return None
    return round(sum(day[field] * day[weight] for day in days) / total, digits)


def get_recent_scores(days: int) -> dict:
    """The last `days` daily scores, oldest first, and their averages for the headline."""
    scores = list(
        get_db()[SCORES]
        .find({}, {"_id": 0, "per_hotspot": 0, "scored_at": 0})
        .sort("date", -1)
        .limit(days)
    )
    scores.reverse()  # oldest first, ready for a chart
    if not scores:
        return {
            "days": [],
            "summary": {"days_scored": 0},
            "first_check_on": first_check_on(),
        }
    rush = "rush_n_slots"
    return {
        "days": scores,
        "summary": {
            "days_scored": len(scores),
            "slots_checked": sum(score["n_slots"] for score in scores),
            "avg_level_accuracy": _average(scores, "level_accuracy"),
            "avg_baseline_level_accuracy": _average(scores, "baseline_level_accuracy"),
            "avg_rush_level_accuracy": _average(
                scores, "rush_level_accuracy", weight=rush
            ),
            "avg_rush_baseline_level_accuracy": _average(
                scores, "rush_baseline_level_accuracy", weight=rush
            ),
            "avg_mae_ratio": _average(scores, "mae_ratio", digits=4),
            "avg_baseline_mae_ratio": _average(scores, "baseline_mae_ratio", digits=4),
            "avg_macro_f1": _average(scores, "macro_f1"),
            "avg_baseline_macro_f1": _average(scores, "baseline_macro_f1"),
        },
    }


def first_check_on() -> str | None:
    """The IST date the first saved forecasts get scored: the day after the oldest
    snapshot (its first collection run after midnight). None if nothing is saved yet."""
    oldest = get_db()[SNAPSHOTS].find_one({}, {"made_on": 1}, sort=[("made_on", 1)])
    if oldest is None:
        return None
    return (date.fromisoformat(oldest["made_on"]) + timedelta(days=1)).isoformat()


def has_snapshot(local_date: date) -> bool:
    return bool(
        get_db()[SNAPSHOTS].count_documents(
            {"made_on": local_date.isoformat()}, limit=1
        )
    )


def has_score(local_date: date) -> bool:
    return bool(
        get_db()[SCORES].count_documents({"date": local_date.isoformat()}, limit=1)
    )
