"""
conftest.py: shared pytest fixtures for the API tests.

Why it exists: every API test gets a fresh in-memory MongoDB (mongomock) and a
test client. Nothing here ever talks to Atlas, TomTom or Open-Meteo.
"""

from collections.abc import Callable, Iterator
from datetime import UTC, datetime, timedelta

import mongomock
import pytest
from fastapi.testclient import TestClient

from app import db
from app.config import settings
from app.main import app
from app.protection import limiter
from app.services import slow_times

HOTSPOT_ID = "paldi-cross-roads"  # a real id from data/hotspots.json
FETCH_DELAY = timedelta(minutes=8)  # readings are taken some minutes into their slot


def current_slot() -> datetime:
    """The start of the current 30-minute slot (UTC), like the collector would use."""
    now = datetime.now(UTC).replace(second=0, microsecond=0)
    return now.replace(minute=now.minute // 30 * 30)


@pytest.fixture(autouse=True)
def not_the_live_database(monkeypatch: pytest.MonkeyPatch) -> None:
    """Tests give the same answers whatever backend/.env on this PC points at."""
    monkeypatch.setattr(settings, "mongodb_db", "test")


@pytest.fixture
def fake_db(monkeypatch: pytest.MonkeyPatch) -> mongomock.Database:
    """A fresh in-memory MongoDB for every test."""
    database = mongomock.MongoClient(tz_aware=True)["test"]
    monkeypatch.setattr(db, "_database", database)
    slow_times.slow_slots_by_day.cache_clear()  # it remembers another test's readings
    return database


@pytest.fixture
def client(fake_db: mongomock.Database, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    """A test client whose database always answers the ping."""
    monkeypatch.setattr(db, "ping", lambda: True)
    limiter.reset()
    return TestClient(app)


@pytest.fixture
def add_reading(fake_db: mongomock.Database) -> Callable[..., datetime]:
    """Returns a function that saves one reading and returns its slot_time."""

    def add(
        hotspot_id: str = HOTSPOT_ID,
        slot_time: datetime | None = None,
        ratio: float = 0.5,
        level: str = "high",
        closed_m: int = 0,
        fetch_delay: timedelta = FETCH_DELAY,
    ) -> datetime:
        slot_time = slot_time or current_slot()
        roads = [
            {"road_type": "Major road", "ratio": ratio, "closed": False, "metres": 900}
        ]
        if closed_m:
            roads.append({**roads[0], "closed": True, "metres": closed_m})
        fake_db["tile_readings"].insert_one(
            {
                "hotspot_id": hotspot_id,
                "slot_time": slot_time,
                "fetched_at": slot_time + fetch_delay,
                "congestion_ratio": ratio,
                "slowest_ratio": 0.25,
                "level": level,
                "roads": roads,
                "source": "tomtom-tiles",
            }
        )
        return slot_time

    return add


@pytest.fixture
def seeded_db(
    fake_db: mongomock.Database, add_reading: Callable[..., datetime]
) -> mongomock.Database:
    """Two hours of readings for one hotspot, every 30 minutes."""
    for slots_ago in range(4):
        add_reading(slot_time=current_slot() - timedelta(minutes=30 * slots_ago))
    return fake_db


@pytest.fixture
def quiet_client(client: TestClient) -> Iterator[TestClient]:
    """Like `client`, but unexpected errors become 500 responses instead of test failures."""
    yield TestClient(app, raise_server_exceptions=False)
