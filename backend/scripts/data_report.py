"""
data_report.py: prints how complete the collected data is: filled slots and level
mix per junction, weather, runs and TomTom usage.

Who calls this:  you, by hand: python -m scripts.data_report --days 7   (run from backend/)
                 Point MONGODB_DB=trafficflow at it to check production data.
                 With --fail-if-stale it is an alarm (exit code 1 = red run + email),
                 run after each collection by .github/workflows/collect.yml.
Why it exists:   the ML needs >= 95% of slots filled; this shows gaps early.
"""

import argparse
import sys
from datetime import UTC, datetime, timedelta

import pandas as pd
from pymongo.database import Database

from app.config import settings
from app.db import get_db
from app.hotspots import load_hotspots
from app.services.collector import round_down_to_slot

LEVELS = ["low", "normal", "high", "heavy"]
MINUTES_PER_DAY = 24 * 60
STALE_AFTER = timedelta(hours=2)  # looser than the website's badge: only real outages
# a junction is patchy with under 80% of the readings of the best-filled junction;
# an outage that hit all junctions is STALE while it lasts, not GAPS for a day after
MIN_FILLED_PCT = 80


def load_period(
    database: Database,
    collection: str,
    start: datetime,
    end: datetime,
    projection: dict | None = None,
) -> pd.DataFrame:
    """Documents with start < slot_time <= end, as a DataFrame (without _id)."""
    query = {"slot_time": {"$gt": start, "$lte": end}}
    fields = {"_id": 0, **(projection or {})}
    return pd.DataFrame(list(database[collection].find(query, fields)))


def hotspot_table(
    readings: pd.DataFrame, hotspot_ids: list[str], expected: int
) -> pd.DataFrame:
    """One row per hotspot: filled slots, fill % and level mix %."""
    rows = []
    for hotspot_id in hotspot_ids:
        mine = (
            readings[readings["hotspot_id"] == hotspot_id]
            if len(readings)
            else readings
        )
        filled = len(mine)
        row = {"hotspot": hotspot_id, "filled": filled, "pct": 100 * filled / expected}
        for level in LEVELS:
            row[level] = 100 * (mine["level"] == level).mean() if filled else 0.0
        rows.append(row)
    return pd.DataFrame(rows)


def print_hotspots(table: pd.DataFrame, expected: int) -> None:
    """Print the per-hotspot table."""
    print(
        f"{'hotspot':<27}{'filled':<9}{'pct':<8}{'low':<5}{'normal':<8}{'high':<6}heavy"
    )
    for row in table.to_dict("records"):
        filled = f"{row['filled']}/{expected}"
        pct = f"{row['pct']:.1f}%"
        low, normal = f"{row['low']:.0f}%", f"{row['normal']:.0f}%"
        high, heavy = f"{row['high']:.0f}%", f"{row['heavy']:.0f}%"
        print(
            f"{row['hotspot']:<27}{filled:<9}{pct:<8}{low:<5}{normal:<8}{high:<6}{heavy}"
        )


def print_totals(
    database: Database, readings: pd.DataFrame, start: datetime, days: int
) -> None:
    """Print collection runs, days with data and TomTom usage."""
    runs = pd.DataFrame(
        list(database["tile_runs"].find({"finished_at": {"$gt": start}}, {"_id": 0}))
    )
    if runs.empty:
        print("collection runs: 0")
    else:
        partly = int((runs["junctions_ok"] < runs["junctions_total"]).sum())
        failed = int((runs["junctions_ok"] == 0).sum())
        print(
            f"collection runs: {len(runs)} ({partly} missed a junction, {failed} saved nothing)"
        )
    # the old per-point readings, for as long as COLLECT_POINT_READINGS was on
    points = sum(
        run.get("tomtom_requests", 0)
        for run in database["collection_runs"].find(
            {"started_at": {"$gt": start}}, {"_id": 0, "tomtom_requests": 1}
        )
    )
    requests = points + (int(runs["tiles_fetched"].sum()) if not runs.empty else 0)
    days_with_data = readings["slot_time"].dt.date.nunique() if len(readings) else 0
    print(
        f"days with data: {days_with_data:<10} TomTom requests: {requests:,} (~ {requests / days:.0f}/day)"
    )


def tile_problems(database: Database, start: datetime, end: datetime) -> list[str]:
    """Why the website's data is stale or patchy (empty list = all fine)."""
    problems = []
    newest = database["tile_readings"].find_one(
        {}, {"_id": 0, "slot_time": 1}, sort=[("slot_time", -1)]
    )
    if newest is None:
        return ["STALE: there are no tile readings at all"]
    age = datetime.now(UTC) - newest["slot_time"].replace(tzinfo=UTC)
    if age > STALE_AFTER:
        hours, minutes = divmod(int(age.total_seconds() // 60), 60)
        problems.append(f"STALE: newest tile reading is {hours}h {minutes}m old")
    tiles = load_period(
        database, "tile_readings", start, end, {"hotspot_id": 1, "slot_time": 1}
    )
    counts = tiles["hotspot_id"].value_counts() if len(tiles) else pd.Series(dtype=int)
    best = int(counts.max()) if len(counts) else 0
    for hotspot in load_hotspots():
        count = int(counts.get(hotspot["id"], 0))
        if count < best * MIN_FILLED_PCT / 100:
            problems.append(
                f"GAPS: {hotspot['id']} has {count} readings, the best junction {best}"
            )
    return problems


def main() -> int:
    parser = argparse.ArgumentParser(description="Data quality report.")
    parser.add_argument(
        "--days", type=int, default=7, help="how many days back to check"
    )
    parser.add_argument(
        "--fail-if-stale",
        action="store_true",
        help="exit 1 if tile data is over 2 h old or one junction has big gaps",
    )
    args = parser.parse_args()
    if args.days < 1:
        print("--days must be at least 1.")
        return 1

    interval_min = settings.collect_interval_min
    end = round_down_to_slot(datetime.now(UTC), interval_min)
    start = end - timedelta(days=args.days)
    expected = args.days * MINUTES_PER_DAY // interval_min
    database = get_db()

    print(
        f"Data report, last {args.days} days (slots of {interval_min} min, "
        f"expected {MINUTES_PER_DAY // interval_min}/day per hotspot)"
    )
    readings = load_period(
        database,
        "tile_readings",
        start,
        end,
        {"hotspot_id": 1, "slot_time": 1, "level": 1},
    )
    hotspot_ids = [hotspot["id"] for hotspot in load_hotspots()]
    print_hotspots(hotspot_table(readings, hotspot_ids, expected), expected)
    weather_filled = len(load_period(database, "weather", start, end))
    print(
        f"{'weather':<27}{str(weather_filled) + '/' + str(expected):<9}{100 * weather_filled / expected:.1f}%"
    )
    everything = expected * len(hotspot_ids)
    print(
        f"tile readings: {len(readings):,}/{everything:,} "
        f"({100 * len(readings) / everything:.1f}%) over {len(hotspot_ids)} junctions"
    )
    print_totals(database, readings, start, args.days)
    if not args.fail_if_stale:
        return 0
    problems = tile_problems(database, start, end)
    for problem in problems:
        print(problem)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
