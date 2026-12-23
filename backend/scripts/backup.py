"""
backup.py: copies the whole database into one folder on this PC, and puts it back.

Who calls this:  you, by hand (run from backend/):
                   python -m scripts.backup                          make a backup
                   python -m scripts.backup --restore FOLDER --into trafficflow_dev
Why it exists:   the free Atlas cluster keeps no backups. The readings can't be collected
                 a second time, so one wrong delete would cost weeks of history.

Each collection becomes <name>.bson.gz, the format of MongoDB's own mongodump, plus
backup.json with the counts. Every file is read back and counted before the backup is
called complete. Backups hold raw TomTom data, which must stay private (D-03): they
go to backend/data_exports/, which git ignores. Never upload them anywhere public.
"""

import argparse
import gzip
import json
import logging
import sys
from datetime import UTC, datetime
from pathlib import Path

import bson
from bson.errors import BSONError
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.config import settings
from app.db import get_db

logger = logging.getLogger(__name__)

BACKUPS = Path(__file__).resolve().parents[1] / "data_exports" / "backups"
MANIFEST = "backup.json"
BATCH_SIZE = 500


def count_documents(file: Path) -> int:
    """Read a backup file from start to end; a damaged file raises an error."""
    with gzip.open(file, "rb") as stream:
        return sum(1 for _ in bson.decode_file_iter(stream))


def make_backup(database: Database, folder: Path) -> dict[str, int]:
    """Write every collection to `folder`. Returns the number of documents of each."""
    folder.mkdir(parents=True)
    counts = {}
    names = sorted(
        name
        for name in database.list_collection_names()
        if not name.startswith("system.")
    )
    for name in names:
        file = folder / f"{name}.bson.gz"
        written = 0
        with gzip.open(file, "wb") as stream:
            for document in database[name].find():
                stream.write(bson.encode(document))
                written += 1
        if count_documents(file) != written:
            raise OSError(f"{file.name} is incomplete")
        counts[name] = written
        print(f"{name:<22}{written:>8,} documents  {file.stat().st_size / 1e6:6.2f} MB")
    manifest = {
        "database": database.name,
        "made_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "documents": counts,
    }
    # written last: a folder without it is a backup that never finished
    (folder / MANIFEST).write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return counts


def restore_backup(database: Database, folder: Path) -> dict[str, int]:
    """Put a backup into an EMPTY database. Returns the number of documents of each."""
    manifest_file = folder / MANIFEST
    if not manifest_file.exists():
        raise ValueError(f"{folder} is not a complete backup ({MANIFEST} is missing).")
    if any(
        database[name].find_one() is not None
        for name in database.list_collection_names()
        if not name.startswith("system.")
    ):
        raise ValueError(
            f"{database.name} already has data in it. Restore into an empty database."
        )
    expected = json.loads(manifest_file.read_text(encoding="utf-8"))["documents"]
    for name, count in expected.items():
        batch, restored = [], 0
        with gzip.open(folder / f"{name}.bson.gz", "rb") as stream:
            for document in bson.decode_file_iter(stream):
                batch.append(document)
                if len(batch) == BATCH_SIZE:
                    database[name].insert_many(batch)
                    restored += len(batch)
                    batch = []
        if batch:
            database[name].insert_many(batch)
            restored += len(batch)
        if restored != count:
            raise OSError(f"{name}: {restored} of {count} documents restored")
        print(f"{name:<22}{restored:>8,} documents")
    return expected


def main() -> int:
    parser = argparse.ArgumentParser(description="Back up or restore the database.")
    parser.add_argument("--restore", type=Path, help="a backup folder to put back")
    parser.add_argument("--into", help="the empty database to restore into")
    args = parser.parse_args()
    logging.basicConfig(level="WARNING", format="%(levelname)s %(name)s: %(message)s")
    if bool(args.restore) != bool(args.into):
        print("--restore and --into go together.")
        return 1
    try:
        if args.restore:
            restore_backup(get_db().client[args.into], args.restore)
            print(f"Restored into {args.into}. The API makes the indexes when it starts.")
            return 0
        now = datetime.now(UTC).astimezone()
        folder = BACKUPS / f"{settings.mongodb_db}-{now:%Y-%m-%d-%H%M}"
        counts = make_backup(get_db(), folder)
        print(f"{sum(counts.values()):,} documents saved in {folder}")
        return 0
    except (ValueError, OSError, BSONError) as error:
        print(error)
        return 1
    except PyMongoError as error:
        # Only the type: the full message may contain the cluster address.
        logger.error("MongoDB error (%s)", type(error).__name__)
        return 1


if __name__ == "__main__":
    sys.exit(main())
