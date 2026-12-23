"""
db.py: the ONE place that knows how to reach MongoDB.

Why: every other file calls get_db() instead of creating its own connection,
and tests can swap in a fake database with use_test_db().
"""

import logging
import threading

from pymongo import MongoClient
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.config import settings

logger = logging.getLogger(__name__)

_client: MongoClient | None = None
_database: Database | None = None
_lock = threading.Lock()


def get_db() -> Database:
    """Return the MongoDB database, connecting once on first use."""
    global _client, _database
    if _database is not None:
        return _database
    with _lock:
        if _database is None:
            if not settings.mongodb_uri:
                raise RuntimeError("MONGODB_URI is not configured.")
            # tz_aware=True -> datetimes come back with timezone info (UTC). See data-model.md §1.
            _client = MongoClient(
                settings.mongodb_uri,
                serverSelectionTimeoutMS=5000,
                connectTimeoutMS=5000,
                socketTimeoutMS=10000,
                tz_aware=True,
            )
            _database = _client[settings.mongodb_db]
    return _database


def close_db() -> None:
    """Close the MongoDB client cleanly on server shutdown."""
    global _client, _database
    with _lock:
        if _client is not None:
            _client.close()
        _client = None
        _database = None


def use_test_db(fake_database: Database) -> None:
    """Tests call this to use a fake (mongomock) database instead of Atlas."""
    global _database
    with _lock:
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
    # run logs delete themselves after 90 days (they are only for checking recent runs)
    _expiring_index(database, "collection_runs", "started_at", RUN_LOG_DAYS)
    _expiring_index(database, "tile_runs", "finished_at", RUN_LOG_DAYS)
    # what the website shows (services/tile_collector.py)
    database["tile_readings"].create_index(
        [("hotspot_id", 1), ("slot_time", 1)], unique=True
    )
    database["tile_readings"].create_index("slot_time")
    # trained models (ml/model_store.py)
    database["model_registry"].create_index("version", unique=True)
    database["model_registry"].create_index("created_at")
    database["model_registry"].create_index([("is_champion", 1), ("created_at", -1)])
    # tracked accuracy (services/accuracy.py): snapshots expire after 180 days so
    # Atlas M0 (512 MB) stays roomy; daily scores in forecast_scores are kept forever.
    database["forecast_snapshots"].create_index(
        [("hotspot_id", 1), ("slot_time", 1), ("made_on", 1)], unique=True
    )
    database["forecast_snapshots"].create_index("made_on")
    _expiring_index(database, "forecast_snapshots", "made_at", SNAPSHOT_RETENTION_DAYS)
    database["forecast_scores"].create_index("date", unique=True)


RUN_LOG_DAYS = 90
SNAPSHOT_RETENTION_DAYS = 180


def _expiring_index(
    database: Database, collection: str, field: str, days: int
) -> None:
    """A TTL index: MongoDB deletes documents `days` after `field`.

    MongoDB refuses to change an existing index's options, so an old plain index
    on the same field is dropped first (this happens once).
    """
    name = f"{field}_1"
    existing = database[collection].index_information().get(name)
    if existing is not None and "expireAfterSeconds" not in existing:
        database[collection].drop_index(name)
    database[collection].create_index(field, expireAfterSeconds=days * 24 * 60 * 60)


def ping() -> bool:
    """True if MongoDB answers within 5 seconds. Never raises."""
    try:
        get_db().command("ping")
        return True
    except (PyMongoError, RuntimeError) as error:
        # every pymongo failure (bad URI, DNS, timeout, auth) or no URI at all: just "no"
        logger.warning("MongoDB ping failed: %s", type(error).__name__)
        return False
