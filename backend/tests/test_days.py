"""
test_days.py: checks holiday and special-day lookups.

Why it exists: forecasts use these answers as features, so wrong dates would quietly hurt accuracy.
"""

from datetime import date

from app.services import days


def test_republic_day_is_a_public_holiday() -> None:
    assert days.is_public_holiday(date(2027, 1, 26))


def test_ordinary_day_is_not_special() -> None:
    ordinary_day = date(2027, 2, 10)
    assert not days.is_public_holiday(ordinary_day)
    assert days.special_day_type(ordinary_day) == "none"
    assert days.special_day_name(ordinary_day) is None


def test_uttarayan_comes_from_our_csv() -> None:
    assert days.special_day_type(date(2027, 1, 14)) == "festival"
    assert days.special_day_name(date(2027, 1, 14)) == "Uttarayan"
