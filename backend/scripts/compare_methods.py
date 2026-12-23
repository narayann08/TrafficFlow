"""
compare_methods.py: puts the per-point readings and the tile readings side by side, per
junction, for the slots that have both.

Who calls this:  you, by hand: python -m scripts.compare_methods --days 5
Why it exists:   to check, with real rush hours, what the tile method sees that points miss.
                 Point readings stopped on 23 Dec 2026; for new ones, collect with
                 COLLECT_POINT_READINGS=true.
"""

import argparse
from datetime import UTC, datetime, timedelta

import pandas as pd

from app.config import settings
from app.db import get_db
from app.levels import ratio_to_level

RUSH_HOURS = (9, 10, 18, 19, 20)  # IST


def load_ratios(collection: str, since: datetime) -> pd.DataFrame:
    """hotspot_id, slot_time and congestion_ratio of one collection."""
    fields = {"_id": 0, "hotspot_id": 1, "slot_time": 1, "congestion_ratio": 1}
    rows = get_db()[collection].find({"slot_time": {"$gte": since}}, fields)
    return pd.DataFrame(rows, columns=["hotspot_id", "slot_time", "congestion_ratio"])


def keep_weekday_rush(data: pd.DataFrame) -> pd.DataFrame:
    """Only Monday to Friday, in the rush hours (IST)."""
    slot_time = pd.to_datetime(data["slot_time"], utc=True)
    local_time = slot_time.dt.tz_convert(settings.timezone)
    is_rush = local_time.dt.hour.isin(RUSH_HOURS) & (local_time.dt.day_of_week < 5)
    return data[is_rush]


def share_jammed(ratios: pd.Series) -> str:
    """How often the level was high or heavy, as a percentage."""
    return f"{ratios.map(ratio_to_level).isin(['high', 'heavy']).mean():.0%}"


def print_comparison(data: pd.DataFrame) -> None:
    """One row per junction: average ratio and share of high/heavy slots, per method."""
    print(
        f"{'junction':26}{'slots':>6}{'now avg':>9}{'jam':>6}{'tiles avg':>11}{'jam':>6}"
    )
    for hotspot_id, rows in data.groupby("hotspot_id"):
        now, tiles = rows["congestion_ratio_now"], rows["congestion_ratio_tiles"]
        print(
            f"{hotspot_id:26}{len(rows):>6}{now.mean():>9.2f}{share_jammed(now):>6}"
            f"{tiles.mean():>11.2f}{share_jammed(tiles):>6}"
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="Compare the two traffic methods.")
    parser.add_argument("--days", type=int, default=5)
    args = parser.parse_args()
    since = datetime.now(UTC) - timedelta(days=args.days)
    both = load_ratios("readings", since).merge(
        load_ratios("tile_readings", since),
        on=["hotspot_id", "slot_time"],
        suffixes=("_now", "_tiles"),
    )
    if both.empty:
        print("No slots have both readings yet.")
        return
    print("All slots")
    print_comparison(both)
    rush = keep_weekday_rush(both)
    if rush.empty:
        print("\nNo weekday rush hours collected yet.")
        return
    print("\nWeekday rush hours only")
    print_comparison(rush)


if __name__ == "__main__":
    main()
