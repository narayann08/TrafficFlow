"""
model_store.py: saves and loads trained models in MongoDB (GridFS bucket "models").

Who calls this:  scripts/train_models.py, scripts/set_champion.py, services/predictor.py
Why not files on disk: Render's free server forgets its disk on every redeploy,
and model files don't belong in git. The card (scores, dates) goes to model_registry.
"""

import io
import logging
from datetime import date

import gridfs
import joblib
from gridfs.errors import NoFile
from pymongo.database import Database

from app.db import get_db

logger = logging.getLogger(__name__)

REGISTRY = "model_registry"
KEEP_FILES = 8
JOBLIB_COMPRESS = 3  # cuts model size 3-5x in Atlas GridFS with minimal CPU cost


def _bucket(database: Database) -> gridfs.GridFS:
    return gridfs.GridFS(database, collection="models")


def next_version(model_name: str, day: date) -> str:
    """'2027-01-17-gradient_boosting', or '...-2', '-3' if that day already has one."""
    base = f"{day.isoformat()}-{model_name}"
    registry = get_db()[REGISTRY]
    version, number = base, 1
    while registry.count_documents({"version": version}, limit=1):
        number += 1
        version = f"{base}-{number}"
    return version


def save_model(model: object, card: dict) -> str:
    """Store the model file and its card (the card must have a version). Returns the version."""
    database = get_db()
    buffer = io.BytesIO()
    joblib.dump(model, buffer, compress=JOBLIB_COMPRESS)
    data = buffer.getvalue()
    bucket = _bucket(database)
    file_id = bucket.put(data, filename=card["version"])
    try:
        database[REGISTRY].insert_one(
            {**card, "gridfs_id": file_id, "file_size_mb": round(len(data) / 1e6, 2)}
        )
    except Exception:
        # Don't leave an unreferenced blob behind if writing the card fails.
        bucket.delete(file_id)
        raise
    return card["version"]


def set_champion(version: str) -> None:
    """Mark exactly one version as the champion. It must exist and still have its file."""
    registry = get_db()[REGISTRY]
    card = registry.find_one({"version": version}, {"gridfs_id": 1})
    if card is None:
        raise ValueError(f"No model version '{version}'.")
    if card.get("gridfs_id") is None:
        raise ValueError(
            f"The file of '{version}' was cleaned up; it can't be champion."
        )
    # Mark the new champion first, then clear others so there is never a moment with zero champions.
    registry.update_one({"version": version}, {"$set": {"is_champion": True}})
    registry.update_many(
        {"version": {"$ne": version}}, {"$set": {"is_champion": False}}
    )


def champion_card() -> dict | None:
    """The champion's card (without _id), or None if nothing is trained yet."""
    return get_db()[REGISTRY].find_one(
        {"is_champion": True}, {"_id": 0}, sort=[("created_at", -1)]
    )


def load_champion() -> tuple[object | None, dict | None]:
    """Return (model, card) for the champion, or (None, None) if missing/unavailable."""
    card = champion_card()
    if card is None:
        return None, None
    try:
        stored = _bucket(get_db()).get(card["gridfs_id"]).read()
    except NoFile:
        logger.warning(
            "Champion %s is missing its GridFS file; falling back to baseline.",
            card.get("version"),
        )
        return None, None
    try:
        return joblib.load(io.BytesIO(stored)), card
    except Exception:  # noqa: BLE001 - any error: an old file can fail in many ways
        # for example a file saved by another scikit-learn version
        logger.exception(
            "Champion %s can't be opened; falling back to baseline.", card["version"]
        )
        return None, None


def list_models() -> list[dict]:
    """Every card, newest first (fields for the set_champion list)."""
    return list(
        get_db()[REGISTRY]
        .find(
            {},
            {
                "_id": 0,
                "version": 1,
                "model_name": 1,
                "created_at": 1,
                "is_champion": 1,
                "gridfs_id": 1,
                "comparison": 1,
            },
        )
        .sort("created_at", -1)
    )


def cleanup_old_models(keep: int = KEEP_FILES) -> int:
    """Delete old model files. Keeps the newest `keep` files and always the champion.

    The card stays in model_registry (it is tiny and keeps the history); only the file goes.
    """
    database = get_db()
    registry = database[REGISTRY]
    cards = list(registry.find({"gridfs_id": {"$ne": None}}).sort("created_at", -1))
    removed = 0
    for card in cards[keep:]:
        if card.get("is_champion"):
            continue
        _bucket(database).delete(card["gridfs_id"])
        registry.update_one({"_id": card["_id"]}, {"$set": {"gridfs_id": None}})
        removed += 1
    return removed
