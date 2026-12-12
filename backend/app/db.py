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
