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
from app.main import app

HOTSPOT_ID = "paldi-cross-roads"  # a real id from data/hotspots.json


def current_slot() -> datetime:
    """The start of the current 30-minute slot (UTC), like the collector would use."""
    now = datetime.now(UTC).replace(second=0, microsecond=0)
    return now.replace(minute=now.minute // 30 * 30)


@pytest.fixture
def fake_db(monkeypatch: pytest.MonkeyPatch) -> mongomock.Database:
    """A fresh in-memory MongoDB for every test."""
    database = mongomock.MongoClient(tz_aware=True)["test"]
    monkeypatch.setattr(db, "_database", database)
    return database


@pytest.fixture
def client(fake_db: mongomock.Database, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    """A test client whose database always answers the ping."""
    monkeypatch.setattr(db, "ping", lambda: True)
    return TestClient(app)


@pytest.fixture
def add_reading(fake_db: mongomock.Database) -> Callable[..., datetime]:
    """Returns a function that saves one reading and returns its slot_time."""

    def add(
        hotspot_id: str = HOTSPOT_ID,
        slot_time: datetime | None = None,
        ratio: float = 0.5,
        level: str = "high",
        current_travel_time_s: int = 180,
    ) -> datetime:
        slot_time = slot_time or current_slot()
        fake_db["readings"].insert_one(
            {
                "hotspot_id": hotspot_id,
                "slot_time": slot_time,
                "current_speed_kmph": 40 * ratio,
                "free_flow_speed_kmph": 40,
                "current_travel_time_s": current_travel_time_s,
                "free_flow_travel_time_s": 90,
                "congestion_ratio": ratio,
                "level": level,
                "confidence": 0.9,
                "road_closure": False,
                "frc": "FRC2",
                "source": "tomtom",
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
