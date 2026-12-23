"""
test_api_traffic.py: checks the live, history and pattern endpoints.

Why it exists: sorting, freshness, IST conversion and averaging must stay correct,
because the website trusts these numbers. Data is seeded in a fake MongoDB.
"""

from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app.services import city_day, traffic_data
from tests.conftest import FETCH_DELAY, HOTSPOT_ID, current_slot

AddReading = Callable[..., datetime]
IST = ZoneInfo("Asia/Kolkata")


@pytest.fixture(autouse=True)
def ordinary_days(monkeypatch: pytest.MonkeyPatch) -> None:
    """No real holiday may fall on a test's dates; tests that want one set it themselves."""
    monkeypatch.setattr(traffic_data, "special_day_name", lambda day: None)
    monkeypatch.setattr(city_day, "special_day_name", lambda day: None)


def test_live_sorted_worst_first(client: TestClient, add_reading: AddReading) -> None:
    add_reading("paldi-cross-roads", ratio=0.9, level="low")
    add_reading("iskcon-cross-roads", ratio=0.3, level="heavy")
    add_reading("shivranjani-cross-roads", ratio=0.6, level="normal")
    body = client.get("/api/traffic/live").json()
    ratios = [h["congestion_ratio"] for h in body["hotspots"]]
    assert ratios == [0.3, 0.6, 0.9]
    assert body["hotspots"][0]["id"] == "iskcon-cross-roads"
    assert body["city"]["hotspots_reporting"] == 3
    assert body["city"]["average_ratio"] == 0.6


def test_live_and_the_city_curve_give_the_same_average(
    client: TestClient, add_reading: AddReading, monkeypatch: pytest.MonkeyPatch
) -> None:
    two_junctions(monkeypatch)
    slot = current_slot()
    add_reading("paldi-cross-roads", ratio=0.755)
    add_reading("iskcon-cross-roads", ratio=0.838)  # together 0.7965: not yet free flow
    city = client.get("/api/traffic/live").json()["city"]
    assert (city["average_ratio"], city["level"]) == (0.796, "normal")
    assert client.get("/api/traffic/city/day").json()["today"][-1] == {
        "slot_time": slot.isoformat().replace("+00:00", "Z"),
        "local_time": slot.astimezone(IST).strftime("%H:%M"),
        "average_ratio": 0.796,
        "level": "normal",
        "junctions": 2,
    }


def test_live_city_average_ignores_stale_hotspots(
    client: TestClient, add_reading: AddReading
) -> None:
    add_reading("paldi-cross-roads", ratio=0.8)
    add_reading(
        "iskcon-cross-roads", slot_time=current_slot() - timedelta(hours=5), ratio=0.1
    )
    body = client.get("/api/traffic/live").json()
    assert len(body["hotspots"]) == 2  # the stale one is still listed ...
    assert body["hotspots"][0]["is_stale"] is True
    assert body["city"]["average_ratio"] == 0.8  # ... but not averaged
    assert body["city"]["hotspots_reporting"] == 1


def test_live_shows_only_the_newest_reading_of_each_junction(
    client: TestClient, add_reading: AddReading
) -> None:
    earlier = current_slot() - timedelta(minutes=30)
    add_reading("paldi-cross-roads", ratio=0.9)
    add_reading("paldi-cross-roads", slot_time=earlier, ratio=0.2)
    add_reading("iskcon-cross-roads", slot_time=earlier, ratio=0.3)
    add_reading("iskcon-cross-roads", ratio=0.7)
    hotspots = client.get("/api/traffic/live").json()["hotspots"]
    ratios = {h["id"]: h["congestion_ratio"] for h in hotspots}
    assert ratios == {"paldi-cross-roads": 0.9, "iskcon-cross-roads": 0.7}


def test_live_says_when_readings_were_really_taken(
    client: TestClient, add_reading: AddReading
) -> None:
    slot = add_reading("paldi-cross-roads")
    add_reading("iskcon-cross-roads", fetch_delay=timedelta(minutes=9))
    body = client.get("/api/traffic/live").json()
    taken = {
        h["id"]: datetime.fromisoformat(h["fetched_at"]) - slot
        for h in body["hotspots"]
    }
    assert taken == {
        "paldi-cross-roads": FETCH_DELAY,
        "iskcon-cross-roads": timedelta(minutes=9),
    }
    assert datetime.fromisoformat(body["updated_at"]) == slot  # still the slot
    assert datetime.fromisoformat(body["fetched_at"]) == slot + timedelta(minutes=9)


def test_live_without_any_data(client: TestClient) -> None:
    body = client.get("/api/traffic/live").json()
    assert body["hotspots"] == []
    assert body["updated_at"] is None
    assert body["fetched_at"] is None
    assert body["city"]["average_ratio"] is None
    assert body["weather"] is None


def test_live_includes_latest_weather(client: TestClient, fake_db: object) -> None:
    fake_db["weather"].insert_many(
        [
            {"slot_time": current_slot() - timedelta(minutes=30), "temperature_c": 20,
             "rain_mm": 1.0, "weather_code": 61},
            {"slot_time": current_slot(), "temperature_c": 27.4,
             "rain_mm": 0.0, "weather_code": 1},
        ]
    )  # fmt: skip
    weather = client.get("/api/traffic/live").json()["weather"]
    assert weather == {"temperature_c": 27.4, "rain_mm": 0.0, "weather_code": 1}


def test_live_leaves_out_weather_that_is_old_or_incomplete(
    client: TestClient, fake_db: object
) -> None:
    good = {"temperature_c": 20, "rain_mm": 0.0, "weather_code": 1}
    fake_db["weather"].insert_one({"slot_time": current_slot() - timedelta(hours=5), **good})  # fmt: skip
    assert client.get("/api/traffic/live").json()["weather"] is None
    fake_db["weather"].insert_one({"slot_time": current_slot() - timedelta(hours=1), **good})  # fmt: skip
    fake_db["weather"].insert_one({"slot_time": current_slot(), **good, "rain_mm": None})  # fmt: skip
    assert client.get("/api/traffic/live").json()["weather"] == good


def test_live_is_not_mistaken_for_a_hotspot_id(client: TestClient) -> None:
    assert client.get("/api/traffic/live").status_code == 200


def test_history_rejects_too_many_hours(client: TestClient) -> None:
    response = client.get(f"/api/traffic/{HOTSPOT_ID}/history?hours=999")
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


def test_history_is_oldest_first(client: TestClient, seeded_db: object) -> None:
    body = client.get(f"/api/traffic/{HOTSPOT_ID}/history?hours=24").json()
    times = [point["slot_time"] for point in body["points"]]
    assert len(times) == 4
    assert times == sorted(times)
    assert body["hours"] == 24
    assert "local_time" in body["points"][0]
    for point in body["points"]:
        delay = datetime.fromisoformat(point["fetched_at"]) - datetime.fromisoformat(
            point["slot_time"]
        )
        assert delay == FETCH_DELAY


def test_history_only_returns_the_requested_window(
    client: TestClient, add_reading: AddReading
) -> None:
    add_reading(slot_time=current_slot())
    add_reading(slot_time=current_slot() - timedelta(hours=10))
    body = client.get(f"/api/traffic/{HOTSPOT_ID}/history?hours=6").json()
    assert len(body["points"]) == 1


def test_pattern_uses_ist_hours(client: TestClient, add_reading: AddReading) -> None:
    # 03:30 UTC is 09:00 IST: the morning rush must land in hour 9, not hour 3.
    moment = current_slot().replace(hour=3, minute=30) - timedelta(days=1)
    add_reading(slot_time=moment, ratio=0.4, level="high")
    body = client.get(f"/api/traffic/{HOTSPOT_ID}/pattern?weeks=1").json()
    assert body["days_covered"] == 1
    cell = body["cells"][0]
    assert cell["hour"] == 9
    assert cell["day_of_week"] == moment.astimezone(IST).weekday()
    assert cell["average_ratio"] == 0.4
    assert cell["samples"] == 1


def test_pattern_averages_readings_in_the_same_cell(
    client: TestClient, add_reading: AddReading
) -> None:
    base = current_slot().replace(hour=3, minute=30) - timedelta(days=1)  # 09:00 IST
    add_reading(slot_time=base, ratio=0.4)
    add_reading(slot_time=base + timedelta(minutes=30), ratio=0.6)  # 09:30 IST
    add_reading(slot_time=base - timedelta(minutes=60), ratio=0.8)  # 08:00 IST
    cells = client.get(f"/api/traffic/{HOTSPOT_ID}/pattern").json()["cells"]
    by_hour = {cell["hour"]: cell for cell in cells}
    assert set(by_hour) == {8, 9}
    assert by_hour[9]["average_ratio"] == 0.5  # mean of 0.4 and 0.6
    assert by_hour[9]["samples"] == 2
    assert by_hour[8]["level"] == "low"


def test_pattern_leaves_out_today(client: TestClient, add_reading: AddReading) -> None:
    # the newest reading must not be part of the usual it is compared with
    add_reading(slot_time=current_slot(), ratio=1.0)
    add_reading(slot_time=current_slot() - timedelta(days=7), ratio=0.5)
    body = client.get(f"/api/traffic/{HOTSPOT_ID}/pattern?weeks=1").json()
    assert body["days_covered"] == 1
    assert [cell["average_ratio"] for cell in body["cells"]] == [0.5]


def test_pattern_leaves_out_holidays(
    client: TestClient, add_reading: AddReading, monkeypatch: pytest.MonkeyPatch
) -> None:
    week_ago, two_weeks_ago = (current_slot() - timedelta(days=d) for d in (7, 14))
    holiday = week_ago.astimezone(IST).date()
    monkeypatch.setattr(
        traffic_data,
        "special_day_name",
        lambda day: "Test holiday" if day == holiday else None,
    )
    add_reading(slot_time=week_ago, ratio=0.9)  # the holiday
    add_reading(slot_time=two_weeks_ago, ratio=0.6)
    body = client.get(f"/api/traffic/{HOTSPOT_ID}/pattern").json()
    assert body["days_covered"] == 1
    assert [cell["average_ratio"] for cell in body["cells"]] == [0.6]


def test_pattern_of_only_holidays_is_empty(
    client: TestClient, add_reading: AddReading, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(traffic_data, "special_day_name", lambda day: "Test holiday")
    add_reading(slot_time=current_slot() - timedelta(days=1), ratio=0.9)
    body = client.get(f"/api/traffic/{HOTSPOT_ID}/pattern").json()
    assert body["cells"] == [] and body["days_covered"] == 0


def test_pattern_with_no_data_is_empty(client: TestClient) -> None:
    body = client.get(f"/api/traffic/{HOTSPOT_ID}/pattern").json()
    assert body["cells"] == []
    assert body["days_covered"] == 0
    assert body["weeks"] == 4


def test_pattern_rejects_bad_weeks(client: TestClient) -> None:
    assert client.get(f"/api/traffic/{HOTSPOT_ID}/pattern?weeks=abc").status_code == 422
    assert client.get(f"/api/traffic/{HOTSPOT_ID}/pattern?weeks=13").status_code == 422


def test_local_time_is_ist() -> None:
    assert (
        traffic_data.to_local_hhmm(datetime(2027, 1, 20, 12, 30, tzinfo=UTC)) == "18:00"
    )


def two_junctions(monkeypatch: object) -> None:
    """Pretend the city has 2 junctions, so 1 reading is "under half" and 2 are enough."""
    monkeypatch.setattr(
        city_day, "load_hotspots", lambda: [{"id": "a"}, {"id": "b"}]
    )  # type: ignore[attr-defined]


def test_city_day_today_and_usual_for_this_weekday(
    client: TestClient, add_reading: AddReading, monkeypatch: object
) -> None:
    two_junctions(monkeypatch)
    now = current_slot()
    add_reading("paldi-cross-roads", slot_time=now, ratio=0.4)
    add_reading("iskcon-cross-roads", slot_time=now, ratio=0.6)
    for ratio, junction in ((0.8, "paldi-cross-roads"), (0.9, "iskcon-cross-roads")):
        add_reading(
            junction, slot_time=now - timedelta(days=7), ratio=ratio
        )  # same weekday
        add_reading(
            junction, slot_time=now - timedelta(days=1), ratio=0.1
        )  # another weekday
    body = client.get("/api/traffic/city/day").json()
    local = traffic_data.to_local_hhmm(now)
    assert [
        (s["local_time"], s["average_ratio"], s["junctions"]) for s in body["today"]
    ] == [(local, 0.5, 2)]
    assert body["today"][0]["level"] == "high"  # 0.5 is under 60% of free flow
    assert body["usual_days"] == 1
    assert body["usual"] == [
        {"local_time": local, "average_ratio": 0.85, "level": "low", "days": 1}
    ]


def test_city_day_skips_slots_read_at_under_half_the_junctions(
    client: TestClient, add_reading: AddReading, monkeypatch: object
) -> None:
    monkeypatch.setattr(  # type: ignore[attr-defined]
        city_day, "load_hotspots", lambda: [{"id": x} for x in "abc"]
    )
    add_reading("paldi-cross-roads", ratio=0.4)  # 1 of 3 junctions: not a city average
    body = client.get("/api/traffic/city/day").json()
    assert body["today"] == []


def test_city_day_leaves_holidays_out_of_the_usual(
    client: TestClient, add_reading: AddReading, monkeypatch: object
) -> None:
    two_junctions(monkeypatch)
    now = current_slot()
    week_ago, two_weeks_ago = now - timedelta(days=7), now - timedelta(days=14)
    holiday = week_ago.astimezone(IST).date()
    monkeypatch.setattr(  # type: ignore[attr-defined]
        city_day,
        "special_day_name",
        lambda day: "Test holiday" if day == holiday else None,
    )
    for junction in ("paldi-cross-roads", "iskcon-cross-roads"):
        add_reading(junction, slot_time=now, ratio=0.5)
        add_reading(junction, slot_time=week_ago, ratio=0.9)  # the holiday
        add_reading(junction, slot_time=two_weeks_ago, ratio=0.7)
    body = client.get("/api/traffic/city/day").json()
    assert body["usual_days"] == 1
    assert [slot["average_ratio"] for slot in body["usual"]] == [0.7]
    assert body["special_day"] is None


def test_city_day_names_a_special_today(
    client: TestClient, monkeypatch: object
) -> None:
    monkeypatch.setattr(  # type: ignore[attr-defined]
        city_day, "special_day_name", lambda day: "Uttarayan"
    )
    assert client.get("/api/traffic/city/day").json()["special_day"] == "Uttarayan"


def test_city_day_is_worked_out_again_when_a_reading_arrives(
    client: TestClient, add_reading: AddReading, monkeypatch: object
) -> None:
    two_junctions(monkeypatch)
    now = current_slot()
    add_reading("paldi-cross-roads", slot_time=now, ratio=0.4)
    add_reading("iskcon-cross-roads", slot_time=now, ratio=0.6)
    assert (
        client.get("/api/traffic/city/day").json()["today"][0]["average_ratio"] == 0.5
    )
    add_reading("law-garden", slot_time=now, ratio=0.8)  # a late reading, same slot
    body = client.get("/api/traffic/city/day").json()
    assert body["today"][0]["average_ratio"] == 0.6


def test_city_day_is_worked_out_again_after_a_second_run_in_the_same_half_hour(
    client: TestClient, fake_db: object, add_reading: AddReading, monkeypatch: object
) -> None:
    two_junctions(monkeypatch)
    slot = add_reading("paldi-cross-roads", ratio=0.8)
    add_reading("iskcon-cross-roads", ratio=0.8)
    today = client.get("/api/traffic/city/day").json()["today"]
    assert today[-1]["average_ratio"] == 0.8
    # the second run replaces the readings, so their number stays the same
    fake_db["tile_readings"].update_many(
        {"slot_time": slot},
        {"$set": {"congestion_ratio": 0.5, "fetched_at": slot + timedelta(minutes=20)}},
    )
    today = client.get("/api/traffic/city/day").json()["today"]
    assert today[-1]["average_ratio"] == 0.5


def test_city_day_without_any_data(client: TestClient) -> None:
    body = client.get("/api/traffic/city/day").json()
    assert body["today"] == [] and body["usual"] == [] and body["usual_days"] == 0
    assert body["date"] == traffic_data.today_local().isoformat()
