"""
test_slow_times.py: checks the note about hours that were often slow on earlier days.

Why it exists: the note states a count ("5 of the last 7 weekdays"). It must count
only days of the same kind, only complete earlier days, and stay silent when there is
too little to go on.
"""

from collections.abc import Callable
from datetime import date, datetime, timedelta

import pytest

from app.ml.dataset import local_midnight_utc
from app.services import predictor, slow_times
from tests.conftest import HOTSPOT_ID

TODAY = date(2027, 1, 15)  # a Friday; 14 Jan (Uttarayan) is a public holiday
NEXT_MONDAY = date(2027, 1, 18)


@pytest.fixture
def add_day(add_reading: Callable[..., datetime]) -> Callable[..., None]:
    """Saves one IST day of readings: free flow, except the slow half hours given."""

    def add(day: date, slow_from: int = 0, slow_to: int = 0) -> None:
        for slot in range(48):
            minutes = slot * 30
            slow = slow_from * 60 <= minutes < slow_to * 60
            add_reading(
                slot_time=local_midnight_utc(day) + timedelta(minutes=minutes),
                ratio=0.45 if slow else 0.9,
            )

    return add


def test_counts_only_days_of_the_same_kind(
    add_day: Callable[..., None], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(predictor, "today_local", lambda: TODAY)
    add_day(date(2027, 1, 8), 18, 20)  # Friday, slow evening
    add_day(date(2027, 1, 9), 18, 20)  # Saturday: another kind of day
    add_day(date(2027, 1, 11), 18, 20)  # Monday, slow evening
    add_day(date(2027, 1, 12))  # Tuesday, free all day
    add_day(date(2027, 1, 13), 18, 20)  # Wednesday, slow evening
    add_day(date(2027, 1, 14), 18, 20)  # Thursday, but a holiday
    add_day(TODAY, 9, 11)  # today isn't over, so it doesn't count yet

    windows = slow_times.slow_windows(HOTSPOT_ID, NEXT_MONDAY, TODAY)
    assert [(w["slow_days"], w["days"]) for w in windows] == [(3, 4)]
    # 5:30 pm has slow neighbours on 3 of 4 days, but only a quarter of its readings
    assert predictor.slow_hint(HOTSPOT_ID, NEXT_MONDAY) == (
        "Slow for part of 6–8 pm on 3 of the last 4 weekdays. Allow extra time then."
    )


def test_a_slow_morning_and_a_slow_evening(
    add_day: Callable[..., None],
    add_reading: Callable[..., datetime],
    fake_db: object,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(predictor, "today_local", lambda: TODAY)
    for day in (11, 12, 13):
        add_day(date(2027, 1, day), 18, 20)
        for minutes in (540, 570):  # 9 and 9:30 am
            fake_db["tile_readings"].update_one(
                {
                    "slot_time": local_midnight_utc(date(2027, 1, day))
                    + timedelta(minutes=minutes)
                },
                {"$set": {"congestion_ratio": 0.3}},
            )
    # half an hour either side counts too: a third of the readings around it were slow
    assert predictor.slow_hint(HOTSPOT_ID, NEXT_MONDAY) == (
        "Slow for part of 8:30–10:30 am on each of the last 3 weekdays "
        "and for part of 5:30–8:30 pm on all of them. Allow extra time then."
    )


def test_silent_with_too_few_days_or_free_roads(add_day: Callable[..., None]) -> None:
    assert slow_times.slow_windows(HOTSPOT_ID, NEXT_MONDAY, TODAY) == []  # no data
    slow_times.slow_slots_by_day.cache_clear()
    add_day(date(2027, 1, 11), 18, 20)
    add_day(date(2027, 1, 12), 18, 20)
    assert slow_times.slow_windows(HOTSPOT_ID, NEXT_MONDAY, TODAY) == []  # 2 days

    slow_times.slow_slots_by_day.cache_clear()
    add_day(date(2027, 1, 13))
    add_day(date(2027, 1, 7))
    add_day(date(2027, 1, 6))
    add_day(date(2027, 1, 5))
    add_day(date(2027, 1, 4))
    # slow on 2 of 7 weekdays: under a third, so not "often"
    assert slow_times.slow_windows(HOTSPOT_ID, NEXT_MONDAY, TODAY) == []


def test_slow_nights_are_left_out(add_day: Callable[..., None]) -> None:
    for day in (11, 12, 13):
        add_day(date(2027, 1, day), 1, 5)
    assert slow_times.slow_windows(HOTSPOT_ID, NEXT_MONDAY, TODAY) == []
