"""
rescore_tiles.py: works out the scores of every saved tile reading again, from its roads.

Who calls this:  you, by hand, after changing a score or a level threshold:
                 python -m scripts.rescore_tiles          (only counts the changes)
                 python -m scripts.rescore_tiles --write  (saves them)
Why it exists:   old and new readings must use the same rule, or charts and models
                 would mix two scales. It is safe to run twice.
"""

import argparse
from collections import Counter

from app.db import get_db
from app.services.tile_collector import score_roads


def main() -> None:
    parser = argparse.ArgumentParser(description="Score the saved tile readings again.")
    parser.add_argument("--write", action="store_true", help="save the new scores")
    args = parser.parse_args()

    collection = get_db()["tile_readings"]
    updates, before, after, total = [], Counter(), Counter(), 0
    for reading in collection.find():
        scores = score_roads(reading["roads"])
        total += 1
        before[reading["level"]] += 1
        after[scores["level"]] += 1
        is_old = "average_ratio" in reading  # a field of the first version
        if is_old or any(reading.get(key) != value for key, value in scores.items()):
            change = {"$set": scores, "$unset": {"average_ratio": ""}}
            updates.append((reading["_id"], change))

    print(f"{len(updates)} of {total} readings change")
    print(f"before: {dict(before)}")
    print(f"after:  {dict(after)}")
    if args.write:
        for reading_id, change in updates:
            collection.update_one({"_id": reading_id}, change)
        print(f"saved {len(updates)}")


if __name__ == "__main__":
    main()
