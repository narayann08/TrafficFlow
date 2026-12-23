"""
test_levels.py: checks the congestion ratio and the four level thresholds.

Why it exists: every reading, forecast and colour in the UI depends on these
two small functions, so their boundaries must never change by accident.
"""

import pytest

from app.levels import congestion_ratio, ratio_to_level


def test_levels_follow_thresholds() -> None:
    assert ratio_to_level(0.95) == "low"
    assert ratio_to_level(0.80) == "low"  # boundary belongs to the better level
    assert ratio_to_level(0.79) == "normal"
    assert ratio_to_level(0.60) == "normal"
    assert ratio_to_level(0.45) == "high"
    assert ratio_to_level(0.40) == "high"
    assert ratio_to_level(0.10) == "heavy"
    assert ratio_to_level(0.95, road_closure=True) == "heavy"


def test_the_level_belongs_to_the_number_that_is_shown() -> None:
    # 0.5996 is saved and sent as 0.6, so it must not get the level below 0.6
    assert ratio_to_level(0.5996) == "normal"
    assert ratio_to_level(0.5994) == "high"  # sent as 0.599


def test_ratio_is_clipped_to_one() -> None:
    # faster than "free flow" still counts as 1.0
    assert congestion_ratio(60, 50) == 1.0


def test_ratio_is_rounded_to_three_decimals() -> None:
    assert congestion_ratio(18, 42) == 0.429


def test_zero_free_flow_speed_is_rejected() -> None:
    with pytest.raises(ValueError):
        congestion_ratio(10, 0)
