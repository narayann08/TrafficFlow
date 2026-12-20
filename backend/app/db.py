"""
db.py: the ONE place that knows how to reach MongoDB.

Why: every other file calls get_db() instead of creating its own connection,
and tests can swap in a fake database with use_test_db().
"""

import logging

from pymongo import MongoClient
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.config import settings

logger = logging.getLogger(__name__)

_database: Database | None = None


def get_db() -> Database:
    """Return the MongoDB database, connecting on first use."""
    global _database
    if _database is None:
        # tz_aware=True -> datetimes come back with timezone info (UTC). See data-model.md §1.
        client = MongoClient(
            settings.mongodb_uri, serverSelectionTimeoutMS=5000, tz_aware=True
        )
        _database = client[settings.mongodb_db]
    return _database


def use_test_db(fake_database: Database) -> None:
    """Tests call this to use a fake (mongomock) database instead of Atlas."""
    global _database
    _database = fake_database


def create_indexes() -> None:
    """Create indexes once (safe to call many times: MongoDB ignores existing ones)."""
    database = get_db()
    # unique keys = the database itself refuses duplicate readings for a slot
    database["readings"].create_index(
        [("hotspot_id", 1), ("slot_time", 1)], unique=True
    )
    database["readings"].create_index("slot_time")
    database["weather"].create_index("slot_time", unique=True)
    database["collection_runs"].create_index("started_at")
    # what the website shows (services/tile_collector.py)
    database["tile_readings"].create_index(
        [("hotspot_id", 1), ("slot_time", 1)], unique=True
    )
    database["tile_readings"].create_index("slot_time")
    # trained models (ml/model_store.py)
    database["model_registry"].create_index("version", unique=True)
    database["model_registry"].create_index([("is_champion", 1), ("created_at", -1)])


def ping() -> bool:
    """True if MongoDB answers within 5 seconds. Never raises."""
    try:
        get_db().command("ping")
        return True
    except (
        PyMongoError
    ) as error:  # every pymongo failure (bad URI, DNS, timeout, auth) -> just "no"
        logger.warning("MongoDB ping failed: %s", type(error).__name__)
        return False
