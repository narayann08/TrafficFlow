"""
hints.py: the short notes under a forecast ("Rain expected 5–7 pm", "Based on only
1 Saturday so far") and the busiest two hours of the day.

Who calls this:  services/predictor.py, for every forecast.
Why it exists:   a curve alone doesn't say why, or how sure it is. These are simple
                 rules on the inputs and the history, not a look inside the model.
"""

from datetime import date

import numpy as np
import pandas as pd

from app.config import settings
from app.levels import ratio_to_level
from app.ml.baseline import (
    EVERYWHERE,
    JUNCTION,
    SAME_DAY_TYPE,
    BaselineModel,
    day_types,
)
from app.ml.features import RAIN_THRESHOLD_MM
from app.services import days, slow_times
from app.timeutil import slot_ranges, time_range, today_local

MAX_HINTS = 3
BUSY_WINDOW_SLOTS = 4  # 2 hours of 30-minute slots
MIN_HISTORY_DAYS = 3  # fewer days of the same type: the forecast is called rough
DAY_TYPE_NAMES = {  # (one, many)
    "weekday": ("weekday", "weekdays"),
    "saturday": ("Saturday", "Saturdays"),
    "sunday_or_holiday": ("Sunday or holiday", "Sundays or holidays"),
}


def make_hints(
    hotspot_id: str,
    local_date: date,
    features: pd.DataFrame,
    slots: list[dict],
    model: object,
    card: dict | None,
) -> list[str]:
    """Up to 3 notes, the most important first."""
    notes = [
        special_day_hint(local_date),
        history_hint(features, slots, model, card),
        slow_hint(hotspot_id, local_date),
        rain_hint(features, slots),
    ]
    return [note for note in notes if note][:MAX_HINTS]


def busiest_window(slots: list[dict]) -> str | None:
    """The 2 hours with the lowest average forecast, as '6–8 pm'.

    None when even those flow freely: there is no busy time to name."""
    ratios = [slot["predicted_ratio"] for slot in slots]
    averages = [
        sum(ratios[start : start + BUSY_WINDOW_SLOTS]) / BUSY_WINDOW_SLOTS
        for start in range(len(ratios) - BUSY_WINDOW_SLOTS + 1)
    ]
    worst = int(np.argmin(averages))
    if ratio_to_level(averages[worst]) == "low":
        return None
    return time_range(slots[worst]["local_time"], BUSY_WINDOW_SLOTS)


def special_day_hint(local_date: date) -> str | None:
    """Names a public holiday or a local event."""
    name = days.special_day_name(local_date)
    if not name:
        return None
    # an event brings crowds out even on a holiday, so "lighter" would be wrong then
    if days.is_public_holiday(local_date) and not days.event_name(local_date):
        return f"Public holiday ({name}). Traffic is usually lighter."
    return f"Special day: {name}. Traffic can differ from a normal day."


def history_hint(
    features: pd.DataFrame, slots: list[dict], model: object, card: dict | None
) -> str | None:
    """Says so when the forecast rests on few or no earlier days of this kind."""
    day_type = day_types(features["day_of_week"][:1], features["is_holiday"][:1])[0]
    one, many = DAY_TYPE_NAMES[day_type]

    if isinstance(model, BaselineModel):
        gap = baseline_gap_hint(model, features, slots, many)
        if gap:
            return gap
        # the median, so that one missed reading at 3 am doesn't make a whole day "rough"
        days_seen = int(np.median(model.days_behind(features)))
    elif card is not None:  # an ML model: its card says how many days it learned from
        days_seen = card["training_data"].get("days_by_type", {}).get(day_type)
    else:
        days_seen = None

    if days_seen is None or days_seen >= MIN_HISTORY_DAYS:
        return None
    return (
        f"Based on only {days_seen} {one if days_seen == 1 else many} so far, "
        "so this forecast is rough."
    )


def baseline_gap_hint(
    model: BaselineModel, features: pd.DataFrame, slots: list[dict], many: str
) -> str | None:
    """Says for which hours the baseline had no earlier day of this kind and fell back."""
    sources = model.sources(features)
    if any(source in (JUNCTION, EVERYWHERE) for source in sources):
        return "This junction has few readings so far, so this forecast is rough."
    fell_back = [
        slot["local_time"]
        for slot, source in zip(slots, sources, strict=True)
        if source != SAME_DAY_TYPE
    ]
    if not fell_back:
        return None
    if len(fell_back) == len(slots):
        return f"No {many} in the history yet, so this is the average of all days."
    return (
        f"Earlier {many} haven't been recorded for {slot_ranges(fell_back)} yet, "
        "so those hours use all days."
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


def rain_hint(features: pd.DataFrame, slots: list[dict]) -> str | None:
    """'Rain expected 5–7 pm ...', leaving out the dry hours in between."""
    rainy = [
        slot["local_time"]
        for slot, rain in zip(slots, features["rain_mm"], strict=True)
        if rain >= RAIN_THRESHOLD_MM
    ]
    if not rainy:
        return None
    return f"Rain expected {slot_ranges(rainy)}. Roads usually slow down in rain."
