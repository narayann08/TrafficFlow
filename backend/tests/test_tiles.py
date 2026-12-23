"""
test_tiles.py: checks the tile method: reading a tile, measuring only the road near a
junction, the scores, saving, and that a broken tile step never breaks
the normal collection.

Tiles are built in memory; no real TomTom request is made.
"""

import sys
from datetime import UTC, datetime

import mapbox_vector_tile
import mongomock
import pytest
import requests

from app import db
from app.hotspots import load_point_hotspots as load_hotspots
from app.services import flow_tiles, tile_collector, tomtom, weather
from scripts import collect_once, compare_methods, rescore_tiles

SLOT = datetime(2027, 1, 20, 12, 30, tzinfo=UTC)
LAT, LON = 23.0272, 72.5300  # far from a tile edge, so one tile holds the circle
SECRET = "secret-key-123"


def road(ratio: float, metres: int, closed: bool = False) -> dict:
    return {
        "road_type": "Major road",
        "ratio": ratio,
        "closed": closed,
        "metres": metres,
    }


def line(ratio: float, parts: list, closed: bool = False) -> dict:
    return {"road_type": "Major road", "ratio": ratio, "closed": closed, "parts": parts}


def east_west_line(ratio: float, half_length_m: float, north_m: float = 0) -> dict:
    """A straight road centred on the junction, in 0..1 tile positions."""
    x, y = flow_tiles.tile_position(LAT, LON)
    width_m = flow_tiles.tile_width_m(LAT)
    half, row = half_length_m / width_m, y % 1 - north_m / width_m
    return line(ratio, [[(x % 1 - half, row), (x % 1 + half, row)]])


def all_tiles(lines: list[dict]) -> dict:
    return {tile: lines for tile in flow_tiles.tiles_around(LAT, LON)}


def test_parse_tile_keeps_only_main_roads() -> None:
    def feature(road_type: str, closed: bool = False) -> dict:
        properties = {"road_type": road_type, "traffic_level": 0.456}
        if closed:
            properties["road_closure"] = True
        return {"geometry": "LINESTRING(0 0, 4096 2048)", "properties": properties}

    content = mapbox_vector_tile.encode(
        {
            "name": "Traffic flow",
            "features": [feature("Major road", closed=True), feature("Local road")],
        },
        default_options={"y_coord_down": True},
    )
    lines = flow_tiles.parse_tile(content)
    assert len(lines) == 1
    assert lines[0]["ratio"] == 0.46
    assert lines[0]["closed"] is True
    assert lines[0]["parts"] == [[(0, 0), (1, 0.5)]]


def test_only_the_road_inside_the_circle_counts() -> None:
    # 4 km of road through the junction, and another road 400 m away
    tiles = all_tiles([east_west_line(0.5, 2000), east_west_line(0.1, 2000, 400)])
    roads = flow_tiles.roads_near(LAT, LON, tiles)
    assert [r["ratio"] for r in roads] == [0.5]
    assert roads[0]["metres"] == pytest.approx(2 * flow_tiles.RADIUS_M, abs=10)


def test_road_outside_the_tile_is_not_counted_twice() -> None:
    # the right half lies beyond the tile edge: the neighbour tile has it too
    width_m = flow_tiles.tile_width_m(LAT)
    half = 100 / width_m
    metres = flow_tiles.metres_inside(
        (1 - half, 0.5), (1 + half, 0.5), (1, 0.5), width_m
    )
    assert metres == pytest.approx(100, abs=5)


def test_slowest_quarter_ratio() -> None:
    roads = [
        road(1.0, 750),
        road(0.2, 125),
        road(0.6, 125),
        road(0.0, 900, closed=True),
    ]
    # the slowest 250 m of 1000 m: 250 / (125 / 0.2 + 125 / 0.6)
    assert flow_tiles.slowest_quarter_ratio(roads) == 0.3
    assert flow_tiles.slowest_quarter_ratio([road(0.0, 100, closed=True)]) is None
    assert flow_tiles.slowest_quarter_ratio([]) is None


def test_the_slowest_quarter_is_never_faster_than_the_whole() -> None:
    # a short standstill: a plain average of the quarter would say 0.72
    roads = [road(0.9, 950), road(0.0, 50)]
    slowest = flow_tiles.slowest_quarter_ratio(roads)
    assert slowest < flow_tiles.travel_time_ratio(roads)


def test_travel_time_ratio() -> None:
    # 500 m at full speed (500) + 500 m at a quarter (2000): 1000 / 2500
    half_jammed = [road(1.0, 500), road(0.25, 500), road(0.0, 900, closed=True)]
    assert flow_tiles.travel_time_ratio(half_jammed) == 0.4
    assert flow_tiles.travel_time_ratio([road(1.0, 500)]) == 1.0
    assert flow_tiles.travel_time_ratio([road(0.0, 500)]) == flow_tiles.MIN_RATIO
    assert flow_tiles.travel_time_ratio([road(0.5, 100, closed=True)]) is None
    assert flow_tiles.travel_time_ratio([]) is None


def test_parse_tile_leaves_out_a_road_without_a_traffic_level() -> None:
    content = mapbox_vector_tile.encode(
        {
            "name": "Traffic flow",
            "features": [
                {
                    "geometry": "LINESTRING(0 0, 4096 2048)",
                    "properties": {"road_type": "Major road"},
                }
            ],
        },
        default_options={"y_coord_down": True},
    )
    assert flow_tiles.parse_tile(content) == []


class FakeResponse:
    def __init__(self, status_code: int, content: bytes = b"") -> None:
        self.status_code, self.content = status_code, content


def answer_with(
    monkeypatch: pytest.MonkeyPatch, *responses: FakeResponse
) -> tuple[list, list]:
    """requests.get gives these responses in turn; returns (calls, pauses)."""
    calls, pauses, queue = [], [], list(responses)

    def fake_get(url: str, **kwargs) -> FakeResponse:
        calls.append(url)
        return queue.pop(0)

    monkeypatch.setattr(flow_tiles.requests, "get", fake_get)
    monkeypatch.setattr(flow_tiles.time, "sleep", pauses.append)
    return calls, pauses


def test_fetch_tile_waits_and_retries_after_too_many_requests(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    empty_tile = mapbox_vector_tile.encode({"name": "Traffic flow", "features": []})
    calls, pauses = answer_with(
        monkeypatch, FakeResponse(429), FakeResponse(200, empty_tile)
    )
    assert flow_tiles.fetch_tile((2874, 1778)) == []
    assert len(calls) == 2
    assert pauses == [flow_tiles.RETRY_WAIT_S]


def test_fetch_tile_does_not_retry_a_bad_key(monkeypatch: pytest.MonkeyPatch) -> None:
    calls, _ = answer_with(monkeypatch, FakeResponse(403), FakeResponse(403))
    with pytest.raises(tomtom.TomTomError, match="HTTP 403"):
        flow_tiles.fetch_tile((2874, 1778))
    assert len(calls) == 1


def test_unreadable_tile_is_a_failed_tile(monkeypatch: pytest.MonkeyPatch) -> None:
    # the collector skips a failed tile's junctions instead of stopping the whole run
    answer_with(monkeypatch, FakeResponse(200, b"not a tile"))
    with pytest.raises(tomtom.TomTomError, match="2874/1778 could not be read"):
        flow_tiles.fetch_tile((2874, 1778))


def test_fetch_tile_error_never_shows_the_key(monkeypatch: pytest.MonkeyPatch) -> None:
    def broken_get(url: str, **kwargs) -> None:
        raise requests.ConnectionError(f"{url}?key={kwargs['params']['key']}")

    monkeypatch.setattr(flow_tiles.settings, "tomtom_api_key", SECRET)
    monkeypatch.setattr(flow_tiles.requests, "get", broken_get)
    monkeypatch.setattr(flow_tiles.time, "sleep", lambda seconds: None)
    with pytest.raises(tomtom.TomTomError) as error:
        flow_tiles.fetch_tile((2874, 1778))
    assert SECRET not in str(error.value)
    assert "ConnectionError" in str(error.value)


def test_junction_file_is_complete() -> None:
    junctions = tile_collector.load_junctions()
    ids = [j["id"] for j in junctions]
    assert len(ids) == len(set(ids)) == 40
    assert {h["id"] for h in load_hotspots()} <= set(ids)  # same ids, so we can compare
    for junction in junctions:
        assert 22.9 < junction["lat"] < 23.2
        assert 72.4 < junction["lon"] < 72.8


@pytest.fixture
def fake_db(monkeypatch: pytest.MonkeyPatch) -> mongomock.Database:
    """An in-memory database and one junction with a slow road through it."""
    database = mongomock.MongoClient(tz_aware=True)["test"]
    monkeypatch.setattr(db, "_database", database)
    junction = {"id": "iskcon-cross-roads", "lat": LAT, "lon": LON}
    monkeypatch.setattr(tile_collector, "load_junctions", lambda: [junction])
    monkeypatch.setattr(
        flow_tiles, "fetch_tile", lambda tile: [east_west_line(0.3, 2000)]
    )
    return database


def test_two_runs_in_one_slot_save_one_reading(fake_db: mongomock.Database) -> None:
    db.create_indexes()
    tile_collector.run_tile_collection(SLOT)
    summary = tile_collector.run_tile_collection(SLOT)
    assert summary["junctions_ok"] == 1
    assert fake_db["tile_readings"].count_documents({}) == 1
    assert fake_db["readings"].count_documents({}) == 0  # the live data is untouched
    reading = fake_db["tile_readings"].find_one()
    assert reading["congestion_ratio"] == 0.3
    assert reading["level"] == "heavy"
    assert reading["roads"][0]["metres"] > 0


def test_rescore_updates_old_readings(
    fake_db: mongomock.Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    tile_collector.run_tile_collection(SLOT)
    expected = fake_db["tile_readings"].find_one()
    fake_db["tile_readings"].update_one(
        {},
        {
            "$set": {"congestion_ratio": 0.9, "level": "low", "average_ratio": 0.9},
            "$unset": {"slowest_ratio": ""},
        },
    )
    monkeypatch.setattr(sys, "argv", ["rescore_tiles"])
    rescore_tiles.main()  # only reports
    assert fake_db["tile_readings"].find_one()["level"] == "low"
    def bulk_updates(self: mongomock.Collection, operations: list) -> None:
        # mongomock cannot read pymongo's UpdateOne; apply them one by one in tests
        for operation in operations:
            self.update_one(operation._filter, operation._doc)

    monkeypatch.setattr(mongomock.Collection, "bulk_write", bulk_updates)
    monkeypatch.setattr(sys, "argv", ["rescore_tiles", "--write"])
    rescore_tiles.main()
    assert fake_db["tile_readings"].find_one() == expected


def test_parse_tile_skips_bool_nan_and_non_line_geometries() -> None:
    content = mapbox_vector_tile.encode(
        {
            "name": "Traffic flow",
            "features": [
                {
                    "geometry": "LINESTRING(0 0, 4096 2048)",
                    "properties": {"road_type": "Major road", "traffic_level": True},
                },
                {
                    "geometry": "POINT(100 100)",
                    "properties": {"road_type": "Major road", "traffic_level": 0.5},
                },
                {
                    "geometry": "LINESTRING(0 0, 4096 2048)",
                    "properties": {"road_type": "Major road", "traffic_level": 0.75},
                },
            ],
        },
        default_options={"y_coord_down": True},
    )
    lines = flow_tiles.parse_tile(content)
    assert len(lines) == 1
    assert lines[0]["ratio"] == 0.75


def test_fully_closed_junction_is_recorded_as_heavy() -> None:
    scores = tile_collector.score_roads([road(0.0, 500, closed=True)])
    assert scores == {"congestion_ratio": 0.0, "level": "heavy", "slowest_ratio": 0.0}
    assert tile_collector.score_roads([]) is None


def test_missing_tile_skips_the_junction(
    fake_db: mongomock.Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fail(tile: tuple) -> None:
        raise tomtom.TomTomError("Tile failed: HTTP 503")

    monkeypatch.setattr(flow_tiles, "fetch_tile", fail)
    summary = tile_collector.run_tile_collection(SLOT)
    assert summary["junctions_ok"] == 0
    assert summary["errors"]
    assert fake_db["tile_readings"].count_documents({}) == 0


def test_broken_tile_step_keeps_the_rest_but_fails_the_run(
    fake_db: mongomock.Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(weather, "fetch_current_weather", dict)

    def crash(slot_time: datetime) -> None:
        raise RuntimeError("bug in the tile step")

    monkeypatch.setattr(collect_once, "run_tile_collection", crash)
    monkeypatch.setattr(sys, "argv", ["collect_once"])
    assert collect_once.main() == 1  # red run, so we get an email
    assert fake_db["collection_runs"].count_documents({}) == 1
    assert fake_db["weather"].count_documents({}) == 1


def test_compare_methods_prints_both(
    fake_db: mongomock.Database,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture,
) -> None:
    monkeypatch.setattr(sys, "argv", ["compare_methods"])
    compare_methods.main()
    assert "No slots have both" in capsys.readouterr().out

    slot = datetime.now(UTC).replace(microsecond=0)
    for collection, ratio in (("readings", 0.9), ("tile_readings", 0.3)):
        fake_db[collection].insert_one(
            {"hotspot_id": "iskcon", "slot_time": slot, "congestion_ratio": ratio}
        )
    compare_methods.main()
    assert "0.90    0%       0.30  100%" in capsys.readouterr().out
