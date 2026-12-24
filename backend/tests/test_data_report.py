"""
test_data_report.py: checks the fill-rate maths of the data quality report.

Why it exists: the ">= 95% of slots filled" check in Phase 2's Definition of Done
relies on this table; a wrong count would hide gaps in the training data.
"""

from collections.abc import Callable
from datetime import UTC, datetime, timedelta

import mongomock
import pandas as pd
import pytest
from pymongo.errors import ServerSelectionTimeoutError

from app.hotspots import load_hotspots
from scripts import data_report
from scripts.data_report import hotspot_table, tile_problems
from tests.conftest import current_slot


def test_hotspot_table_counts_fill_rate_and_levels() -> None:
    readings = pd.DataFrame(
        [
            {"hotspot_id": "a", "level": "low"},
            {"hotspot_id": "a", "level": "high"},
            {"hotspot_id": "a", "level": "low"},
            {"hotspot_id": "a", "level": "heavy"},
        ]
    )
    table = hotspot_table(readings, ["a", "b"], expected=8).set_index("hotspot")
    assert table.loc["a", "filled"] == 4
    assert table.loc["a", "pct"] == 50.0
    assert table.loc["a", "low"] == 50.0
    assert table.loc["b", "filled"] == 0  # a hotspot with no data still shows up


def test_hotspot_table_with_no_readings_at_all() -> None:
    table = hotspot_table(pd.DataFrame(), ["a"], expected=48)
    assert table.loc[0, "pct"] == 0.0


def fill(
    add_reading: Callable[..., datetime],
    start: datetime,
    slots: int,
    skip: str | None = None,
) -> None:
    """`slots` readings after `start` for every junction except `skip`."""
    for hotspot in load_hotspots():
        if hotspot["id"] != skip:
            for slot in range(slots):
                # the report's window is start < slot_time <= end
                add_reading(
                    hotspot_id=hotspot["id"],
                    slot_time=start + timedelta(minutes=30 * (slot + 1)),
                )


def test_stale_alarm_is_quiet_when_tiles_are_fresh_and_full(
    fake_db: mongomock.Database, add_reading: Callable[..., datetime]
) -> None:
    end = current_slot()
    start = end - timedelta(hours=2)
    fill(add_reading, start, slots=4)
    assert tile_problems(fake_db, start, end) == []


def test_stale_alarm_names_old_data(
    fake_db: mongomock.Database, add_reading: Callable[..., datetime]
) -> None:
    end = current_slot()
    start = end - timedelta(hours=8)
    fill(add_reading, start, slots=6)  # nothing in the last 5 hours
    problems = tile_problems(fake_db, start, end)
    # an outage that hit every junction is STALE, not 40 GAPS lines
    assert len(problems) == 1
    assert problems[0].startswith("STALE: newest tile reading is 5h")


def test_stale_alarm_names_a_junction_with_gaps(
    fake_db: mongomock.Database, add_reading: Callable[..., datetime]
) -> None:
    end = current_slot()
    start = end - timedelta(hours=5)
    broken = load_hotspots()[0]["id"]
    fill(add_reading, start, slots=10, skip=broken)
    for slot in range(7):
        add_reading(
            hotspot_id=broken, slot_time=start + timedelta(minutes=30 * (slot + 1))
        )
    assert tile_problems(fake_db, start, end) == [
        f"GAPS: {broken} has 7 readings, the best junction 10"
    ]


def test_stale_alarm_with_an_empty_database(fake_db: mongomock.Database) -> None:
    now = datetime.now(UTC)
    assert tile_problems(fake_db, now, now) == [
        "STALE: there are no tile readings at all"
    ]


@pytest.mark.parametrize(
    ("used_mb", "warned", "exit_code"),
    [(18, False, 0), (400, True, 0), (470, True, 1), (None, False, 0)],
)
def test_full_database_warns_early_and_fails_late(
    fake_db: mongomock.Database,
    add_reading: Callable[..., datetime],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture,
    used_mb: float | None,
    warned: bool,
    exit_code: int,
) -> None:
    fill(add_reading, current_slot() - timedelta(hours=2), slots=4)
    monkeypatch.setattr(data_report, "storage_used_mb", lambda database: used_mb)
    monkeypatch.setattr(
        "sys.argv", ["data_report", "--days", "1", "--fail-if-stale"]
    )
    assert data_report.main() == exit_code
    printed = capsys.readouterr().out
    assert ("::warning::STORAGE" in printed) is warned
    assert f"database space: {used_mb or 'unknown'} of 512 MB" in printed


def test_a_database_error_is_printed_without_the_cluster_address(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture
) -> None:
    def unreachable() -> None:
        raise ServerSelectionTimeoutError("cluster0.abcde.mongodb.net:27017: timed out")

    monkeypatch.setattr(data_report, "get_db", unreachable)
    monkeypatch.setattr("sys.argv", ["data_report", "--fail-if-stale"])
    assert data_report.main() == 1  # still a red run and an email
    printed = capsys.readouterr()
    assert "MongoDB error (ServerSelectionTimeoutError)" in printed.out
    assert "mongodb.net" not in printed.out + printed.err
