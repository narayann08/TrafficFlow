"""
timeutil.py: tiny time helpers shared by the services.

Who calls this:  most services, and the ML code
Why it exists:   every time is STORED in UTC and SHOWN in Indian time (UTC + 5:30).
                 These helpers do the converting, so the rule stays in one spot.
"""

from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

import pandas as pd

from app.config import settings

MINUTES_PER_DAY = 24 * 60


# --- One moment ---------------------------------------------------------------------


def _as_utc(moment: datetime) -> datetime:
    """Give a datetime a UTC timezone if it has none (we always store UTC)."""
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def to_local_hhmm(moment: datetime) -> str:
    """Show a UTC time as Indian "HH:MM". Example: 12:30 UTC -> "18:00"."""
    return _as_utc(moment).astimezone(ZoneInfo(settings.timezone)).strftime("%H:%M")


def today_local() -> date:
    """Today's date in India (not UTC: from 18:30 UTC it is already tomorrow in Ahmedabad)."""
    return datetime.now(ZoneInfo(settings.timezone)).date()


def minutes_since(moment: datetime) -> int:
    """Whole minutes between `moment` and now."""
    return int((datetime.now(UTC) - _as_utc(moment)).total_seconds() // 60)


# --- A whole table column of moments --------------------------------------------------


def to_utc_times(column: pd.Series) -> pd.Series:
    """A column of times as UTC, all in the same unit, or pandas refuses to join them."""
    return pd.to_datetime(column, utc=True).dt.as_unit("us")


def to_local_times(column: pd.Series) -> pd.Series:
    """A column of UTC times in Indian time, so that hours and dates are the local ones."""
    return pd.to_datetime(column, utc=True).dt.tz_convert(settings.timezone)


# --- Times the way people say them ----------------------------------------------------


def to_minutes(hhmm: str) -> int:
    """Minutes since midnight. Example: '17:30' -> 1050."""
    hours, minutes = map(int, hhmm.split(":"))
    return hours * 60 + minutes


def clock_parts(minutes: int) -> tuple[str, str]:
    """1050 -> ('5:30', 'pm'), 1080 -> ('6', 'pm'), 0 -> ('12', 'am')."""
    hours, mins = minutes // 60 % 24, minutes % 60
    hour12 = hours % 12 or 12
    clock = f"{hour12}:{mins:02d}" if mins else str(hour12)
    return clock, "am" if hours < 12 else "pm"


def time_range(start: str, slots_long: int) -> str:
    """'17:00' and 4 slots -> '5–7 pm'; '11:00' and 4 -> '11 am–1 pm'; '22:00' and 4 -> '10 pm–midnight'."""
    begin = to_minutes(start)
    end = begin + slots_long * settings.collect_interval_min
    first, first_half = clock_parts(begin)
    if end >= MINUTES_PER_DAY:
        return f"{first} {first_half}–midnight"
    last, last_half = clock_parts(end)
    if first_half == last_half:
        return f"{first}–{last} {last_half}"
    return f"{first} {first_half}–{last} {last_half}"


def slot_ranges(times: list[str]) -> str:
    """['00:00', '00:30', '06:00'] -> '12–1 am and 6–6:30 am' (at most 2 ranges)."""
    runs: list[list[str]] = []  # neighbouring half hours, grouped
    for hhmm in times:
        follows = runs and (
            to_minutes(hhmm) - to_minutes(runs[-1][-1]) == settings.collect_interval_min
        )
        if follows:
            runs[-1].append(hhmm)
        else:
            runs.append([hhmm])
    text = " and ".join(time_range(run[0], len(run)) for run in runs[:2])
    return text + (" and other hours" if len(runs) > 2 else "")
