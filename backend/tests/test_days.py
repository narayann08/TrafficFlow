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


def test_a_holiday_with_a_local_event_names_both() -> None:
    christmas = date(2026, 12, 25)
    assert days.is_public_holiday(christmas)
    assert days.event_name(christmas) == "Kankaria Carnival"
    assert days.special_day_name(christmas) == "Christmas and Kankaria Carnival"
    assert days.event_name(date(2027, 1, 14)) is None  # Uttarayan is the holiday itself


def test_gujarat_official_dates_beat_the_library() -> None:
    # the library guessed these lunar dates differently from Gujarat's 2027 list
    assert days.is_public_holiday(date(2027, 1, 14))  # Uttarayan
    assert not days.is_public_holiday(date(2027, 1, 15))  # Vasi Uttarayan: optional
    assert days.special_day_type(date(2027, 1, 15)) == "festival"
    assert days.is_public_holiday(date(2027, 3, 23))  # Dhuleti
    assert not days.is_public_holiday(date(2027, 3, 22))
    assert days.special_day_name(date(2027, 3, 22)) == "Holi (Holika Dahan)"
    assert days.is_public_holiday(date(2027, 4, 19))  # Mahavir Janma Kalyanak
    assert not days.is_public_holiday(date(2027, 4, 18))


def test_every_special_day_row_is_valid() -> None:
    import csv

    with open(days.SPECIAL_DAYS_FILE, encoding="utf-8") as file:
        rows = list(csv.DictReader(file))
    real = [row for row in rows if not row["date"].startswith("YYYY")]
    assert len({row["date"] for row in real}) == len(real)  # one row per day
    for row in real:
        date.fromisoformat(row["date"])
        assert row["type"] in {"festival", "match", "procession", "other"}
    assert days.special_day_type(date(2027, 7, 5)) == "procession"  # Rath Yatra
