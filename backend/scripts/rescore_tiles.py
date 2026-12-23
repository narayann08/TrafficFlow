"""
rescore_tiles.py: works out the scores of every saved tile reading again, from its roads.

Who calls this:  you, by hand, after changing a score or a level threshold:
                 python -m scripts.rescore_tiles          (only counts the changes)
                 python -m scripts.rescore_tiles --write  (saves them)
Why it exists:   old and new readings must use the same rule, or charts and models
                 would mix two scales. It is safe to run twice.
"""

import argparse
import sys
from collections import Counter

from pymongo import UpdateOne

from app.db import get_db
from app.services.tile_collector import score_roads
from scripts.production import add_production_flag, may_write

BATCH_SIZE = 500


def main() -> int:
    parser = argparse.ArgumentParser(description="Score the saved tile readings again.")
    parser.add_argument("--write", action="store_true", help="save the new scores")
    add_production_flag(parser)
    args = parser.parse_args()
    if args.write and not may_write(args):
        return 1

    collection = get_db()["tile_readings"]
    operations, before, after, total = [], Counter(), Counter(), 0
    for reading in collection.find():
        scores = score_roads(reading.get("roads", []))
        if scores is None:
            continue
        total += 1
        before[reading["level"]] += 1
        after[scores["level"]] += 1
        is_old = "average_ratio" in reading  # a field of the first version
        if is_old or any(reading.get(key) != value for key, value in scores.items()):
            change = {"$set": scores, "$unset": {"average_ratio": ""}}
            operations.append(UpdateOne({"_id": reading["_id"]}, change))

    print(f"{len(operations)} of {total} readings change")
    print(f"before: {dict(before)}")
    print(f"after:  {dict(after)}")
    if args.write:
        for start in range(0, len(operations), BATCH_SIZE):
            collection.bulk_write(operations[start : start + BATCH_SIZE])
        print(f"saved {len(operations)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
