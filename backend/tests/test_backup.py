"""
test_backup.py: checks that a backup holds everything and can really be put back.

Why it exists: a backup nobody has restored is only a hope. Restoring must also never
write over data that is still there.
"""

import gzip
import sys
from collections.abc import Callable
from datetime import datetime, timedelta
from pathlib import Path

import mongomock
import pytest
from bson.errors import BSONError

from app import db
from app.config import settings
from scripts import backup
from tests.conftest import current_slot


@pytest.fixture
def full_db(
    fake_db: mongomock.Database, add_reading: Callable[..., datetime]
) -> mongomock.Database:
    for slots_ago in range(3):
        add_reading(slot_time=current_slot() - timedelta(minutes=30 * slots_ago))
    fake_db["models.chunks"].insert_one({"n": 0, "data": b"\x00\x01 a trained model"})
    return fake_db


def everything(database: mongomock.Database) -> dict[str, list[dict]]:
    return {name: list(database[name].find()) for name in database.list_collection_names()}


def test_backup_and_restore_give_back_every_document(
    full_db: mongomock.Database, tmp_path: Path
) -> None:
    folder = tmp_path / "copy"
    assert backup.make_backup(full_db, folder) == {
        "models.chunks": 1,
        "tile_readings": 3,
    }
    empty = mongomock.MongoClient(tz_aware=True)["restored"]
    backup.restore_backup(empty, folder)
    assert everything(empty) == everything(full_db)


def test_restore_never_touches_a_database_with_data(
    full_db: mongomock.Database, tmp_path: Path
) -> None:
    folder = tmp_path / "copy"
    backup.make_backup(full_db, folder)
    before = everything(full_db)
    with pytest.raises(ValueError, match="already has data"):
        backup.restore_backup(full_db, folder)
    assert everything(full_db) == before


def test_unfinished_or_damaged_backups_are_refused(
    full_db: mongomock.Database, tmp_path: Path
) -> None:
    empty = mongomock.MongoClient(tz_aware=True)["restored"]
    folder = tmp_path / "copy"
    backup.make_backup(full_db, folder)

    file = folder / "tile_readings.bson.gz"
    whole = gzip.decompress(file.read_bytes())
    file.write_bytes(gzip.compress(whole[: len(whole) // 2]))  # cut off halfway
    with pytest.raises(BSONError):
        backup.count_documents(file)

    (folder / backup.MANIFEST).unlink()
    with pytest.raises(ValueError, match="not a complete backup"):
        backup.restore_backup(empty, folder)


def test_command_line(
    full_db: mongomock.Database,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture,
) -> None:
    monkeypatch.setattr(backup, "BACKUPS", tmp_path)
    monkeypatch.setattr(sys, "argv", ["backup"])
    assert backup.main() == 0
    [folder] = tmp_path.iterdir()
    assert folder.name.startswith(f"{settings.mongodb_db}-{datetime.now():%Y-%m-%d}")
    assert "4 documents saved" in capsys.readouterr().out

    monkeypatch.setattr(sys, "argv", ["backup", "--restore", str(folder)])
    assert backup.main() == 1  # where to?

    arguments = ["backup", "--restore", str(folder), "--into", "restored"]
    monkeypatch.setattr(sys, "argv", arguments)
    assert backup.main() == 0
    assert db.get_db().client["restored"]["tile_readings"].count_documents({}) == 3
    assert backup.main() == 1  # a second time: it has data now
