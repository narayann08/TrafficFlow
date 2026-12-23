"""
days.py: answers "is this date special?": public holidays (holidays library)
and local events from data/special_days.csv (Uttarayan, Navratri, matches...).

Named days.py (not calendar.py) so it isn't confused with Python's built-in calendar module.
"""

import csv
from datetime import date
from functools import lru_cache
from pathlib import Path

import holidays

SPECIAL_DAYS_FILE = Path(__file__).resolve().parents[2] / "data" / "special_days.csv"
HOLIDAY_YEARS = range(2026, 2031)


# The holidays library calculates lunar dates itself and sometimes picks another day
# than the Gujarat government. The state's own list wins (2027: GAD notification of
# 4 Nov 2026, checked 20 Dec 2026). None = not a public holiday in Gujarat.
HOLIDAY_FIXES: dict[date, str | None] = {
    date(2027, 1, 15): None,  # Vasi Uttarayan, only optional: data/special_days.csv
    date(2027, 1, 14): "Uttarayan",
    date(2027, 3, 22): None,  # Holi (Holika Dahan) evening, only optional
    date(2027, 3, 23): "Dhuleti",  # the colours day is the public holiday
    date(2027, 4, 18): None,
    date(2027, 4, 19): "Mahavir Janma Kalyanak",
    date(2027, 5, 8): None,  # Parshuram Jayanti: not notified (a Saturday)
    date(2027, 5, 20): None,  # Buddha Purnima: only optional in Gujarat
}


@lru_cache
def _public_holidays() -> holidays.HolidayBase:
    public = holidays.country_holidays("IN", subdiv="GJ", years=HOLIDAY_YEARS)
    for day, name in HOLIDAY_FIXES.items():
        if day in public:
            public.pop(day)
        if name:
            public[day] = name
    return public


@lru_cache
def _special_days() -> dict[date, dict]:
    """date -> {"name": ..., "type": ...}. Rows with placeholder dates are skipped."""
    result = {}
    with open(SPECIAL_DAYS_FILE, encoding="utf-8") as file:
        for row in csv.DictReader(file):
            try:
                day = date.fromisoformat(row["date"])
            except ValueError:
                continue  # e.g. "YYYY-MM-DD" placeholder
            result[day] = {"name": row["name"], "type": row["type"]}
    return result


def is_public_holiday(day: date) -> bool:
    """True if the day is a public holiday in Gujarat."""
    return day in _public_holidays()


def special_day_type(day: date) -> str:
    """'festival', 'match', 'procession', 'other', or 'none'."""
    return _special_days().get(day, {}).get("type", "none")


def event_name(day: date) -> str | None:
    """Name of the local event on this day, or None. A holiday's own row is not an event."""
    name = _special_days().get(day, {}).get("name")
    return None if name == _public_holidays().get(day) else name


def special_day_name(day: date) -> str | None:
    """Name of the holiday or local event on this day (both, when there are two), or None."""
    names = [name for name in (_public_holidays().get(day), event_name(day)) if name]
    return " and ".join(names) or None
