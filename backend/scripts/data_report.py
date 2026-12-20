"""
data_report.py: prints how complete the collected data is: filled slots per
hotspot, low-confidence share, level mix, weather, runs and TomTom usage.

Who calls this:  you, by hand: python -m scripts.data_report --days 7   (run from backend/)
                 Point MONGODB_DB=trafficflow at it to check production data.
Why it exists:   the ML needs >= 95% of slots filled; this shows gaps early.
"""

import argparse
from datetime import UTC, datetime, timedelta

import pandas as pd
from pymongo.database import Database

from app.config import settings
from app.db import get_db
from app.hotspots import load_point_hotspots
from app.services.collector import round_down_to_slot

LEVELS = ["low", "normal", "high", "heavy"]
LOW_CONFIDENCE = 0.5  # TomTom confidence below this = mostly guessed, not measured
MINUTES_PER_DAY = 24 * 60


def load_period(
    database: Database, collection: str, start: datetime, end: datetime
) -> pd.DataFrame:
    """Documents with start < slot_time <= end, as a DataFrame (without _id)."""
    query = {"slot_time": {"$gt": start, "$lte": end}}
    return pd.DataFrame(list(database[collection].find(query, {"_id": 0})))


def hotspot_table(
    readings: pd.DataFrame, hotspot_ids: list[str], expected: int
) -> pd.DataFrame:
    """One row per hotspot: filled slots, fill %, low-confidence % and level mix %."""
    rows = []
    for hotspot_id in hotspot_ids:
        mine = (
            readings[readings["hotspot_id"] == hotspot_id]
            if len(readings)
            else readings
        )
        filled = len(mine)
        row = {"hotspot": hotspot_id, "filled": filled, "pct": 100 * filled / expected}
        row["low_conf"] = (
            100 * (mine["confidence"] < LOW_CONFIDENCE).mean() if filled else 0.0
        )
        for level in LEVELS:
            row[level] = 100 * (mine["level"] == level).mean() if filled else 0.0
        rows.append(row)
    return pd.DataFrame(rows)


def print_hotspots(table: pd.DataFrame, expected: int) -> None:
    """Print the per-hotspot table."""
    print(
        f"{'hotspot':<27}{'filled':<9}{'pct':<7}{'low_conf(<0.5)':<16}"
        f"{'low':<5}{'normal':<8}{'high':<6}heavy"
    )
    for row in table.to_dict("records"):
        filled = f"{row['filled']}/{expected}"
        pct, low_conf = f"{row['pct']:.1f}%", f"{row['low_conf']:.1f}%"
        low, normal = f"{row['low']:.0f}%", f"{row['normal']:.0f}%"
        high, heavy = f"{row['high']:.0f}%", f"{row['heavy']:.0f}%"
        print(
            f"{row['hotspot']:<27}{filled:<9}{pct:<7}{low_conf:<16}"
            f"{low:<5}{normal:<8}{high:<6}{heavy}"
        )


def print_totals(
    database: Database, readings: pd.DataFrame, start: datetime, days: int
) -> None:
    """Print collection runs, days with data and TomTom usage."""
    runs = pd.DataFrame(
        list(
            database["collection_runs"].find({"started_at": {"$gt": start}}, {"_id": 0})
        )
    )
    if runs.empty:
        print("collection runs: 0")
    else:
        with_failures = int((runs["hotspots_failed"] > 0).sum())
        fully_failed = int((runs["hotspots_ok"] == 0).sum())
        print(
            f"collection runs: {len(runs)} ({with_failures} with failures, {fully_failed} fully failed)"
        )
    days_with_data = readings["slot_time"].dt.date.nunique() if len(readings) else 0
    requests = int(runs["tomtom_requests"].sum()) if not runs.empty else 0
    print(
        f"days with data: {days_with_data:<10} TomTom requests: {requests:,} (~ {requests / days:.0f}/day)"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Data quality report.")
    parser.add_argument(
        "--days", type=int, default=7, help="how many days back to check"
    )
    args = parser.parse_args()

    interval_min = settings.collect_interval_min
    end = round_down_to_slot(datetime.now(UTC), interval_min)
    start = end - timedelta(days=args.days)
    expected = args.days * MINUTES_PER_DAY // interval_min
    database = get_db()

    print(
        f"Data report, last {args.days} days (slots of {interval_min} min, "
        f"expected {MINUTES_PER_DAY // interval_min}/day per hotspot)"
    )
    readings = load_period(database, "readings", start, end)
    hotspot_ids = [hotspot["id"] for hotspot in load_point_hotspots(active_only=True)]
    print_hotspots(hotspot_table(readings, hotspot_ids, expected), expected)
    weather_filled = len(load_period(database, "weather", start, end))
    print(
        f"{'weather':<27}{str(weather_filled) + '/' + str(expected):<9}{100 * weather_filled / expected:.1f}%"
    )
    print_totals(database, readings, start, args.days)


if __name__ == "__main__":
    main()
