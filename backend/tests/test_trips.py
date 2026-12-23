"""Trip times: the distance table and the minutes made from it."""

import pytest

from app.hotspots import load_hotspots
from app.services import trips
from scripts.road_distances import shortest_km


def slots(*ratios: float) -> list[dict]:
    return [{"predicted_ratio": ratio} for ratio in ratios]


def test_every_two_junctions_have_a_distance() -> None:
    """Fails when a junction is added without running scripts/road_distances.py."""
    ids = [junction["id"] for junction in load_hotspots()]
    for a in ids:
        for b in ids:
            km = trips.road_km(a, b)
            assert km == trips.road_km(b, a)
            assert (km == 0) if a == b else (0.2 < km < 30)


def test_a_known_distance() -> None:
    # about 6.5 km along Satellite Road, 13 minutes when the roads are empty
    km = trips.road_km("iskcon-cross-roads", "paldi-cross-roads")
    assert 5.5 < km < 7.5
    assert 10 < trips.empty_minutes(km) < 15


def test_ratio_after_reads_between_slots() -> None:
    day = slots(0.8, 0.4, 0.6)
    assert trips.ratio_after(day, 0, 0) == 0.8
    assert trips.ratio_after(day, 0, 15) == pytest.approx(0.6)  # halfway to 0.4
    assert trips.ratio_after(day, 1, 30) == pytest.approx(0.6)
    assert trips.ratio_after(day, 2, 45) == 0.6  # past the end: the last value


def test_empty_roads_take_the_empty_time() -> None:
    day = slots(1, 1, 1)
    assert trips.drive([10, 5], [day, day, day], 0) == ([0, 10, 15], 1)


def test_a_leg_is_as_slow_as_its_two_ends() -> None:
    # 10 empty minutes from a free junction to one at half speed: 10 x (1 + 2) / 2
    minutes, ratio = trips.drive([10], [slots(1, 1), slots(0.5, 0.5)], 0)
    assert minutes == [0, 15]
    assert ratio == pytest.approx(10 / 15)


def test_a_jam_cannot_hide_behind_freer_junctions() -> None:
    free, jam = slots(0.95, 0.95, 0.95, 0.95), slots(0.2, 0.2, 0.2, 0.2)
    _, ratio = trips.drive([10, 10], [free, jam, free], 0)
    assert ratio < 0.4  # an arithmetic average would say 0.7


def test_a_standstill_still_ends() -> None:
    minutes, ratio = trips.drive([10], [slots(0.0, 0.0), slots(0.0, 0.0)], 0)
    assert minutes[-1] == pytest.approx(200)
    assert ratio == pytest.approx(0.05)


def test_distances_keep_the_shortest_way() -> None:
    one_way = [[0, 5300], [1800, 0]]  # a point on a flyover: a detour to leave it
    moved = [[0, 540], [610, 0]]
    assert shortest_km([one_way, moved]) == [[0, 0.54], [0.54, 0]]
