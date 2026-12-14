"""
collect_once.py: runs ONE collection and prints a one-line summary.

Who calls this:  GitHub Actions every 30 min (.github/workflows/collect.yml),
                 or you, by hand: python -m scripts.collect_once   (run from backend/)
Why it exists:   a tiny entry point whose exit code tells GitHub if the run worked.
                 Exit 1 (red run + email) only if MongoDB is unreachable, or if one
                 of the two methods saved nothing. Partial failures are logged in
                 collection_runs and tile_runs.
"""

import argparse
import logging
import sys
from datetime import datetime

from pymongo.errors import PyMongoError

from app.config import settings
from app.db import create_indexes
from app.services.collector import run_collection
from app.services.tile_collector import run_tile_collection

logger = logging.getLogger(__name__)


def setup_logging() -> None:
    """Log to the console; keep urllib3 quiet because its DEBUG lines contain our key."""
    logging.basicConfig(
        level=settings.log_level,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    logging.getLogger("urllib3").setLevel(logging.WARNING)


def format_summary(summary: dict) -> str:
    """Example: Slot 2027-01-20T12:30Z: 10/10 hotspots, weather ok, 10 TomTom requests, 6.2 s"""
    total = summary["hotspots_ok"] + summary["hotspots_failed"]
    slot = summary["slot_time"].strftime("%Y-%m-%dT%H:%MZ")
    weather = "weather ok" if summary["weather_ok"] else "weather FAILED"
    return (
        f"Slot {slot}: {summary['hotspots_ok']}/{total} hotspots, {weather}, "
        f"{summary['tomtom_requests']} TomTom requests, {summary['duration_s']} s"
    )


def collect_tiles(slot_time: datetime) -> bool:
    """Measure all junctions with traffic tiles. True if at least one was saved."""
    try:
        tiles = run_tile_collection(slot_time)
    except Exception as error:  # noqa: BLE001 - reported through the exit code
        # Only the type: the full message may contain the cluster address.
        logger.error("Tile collection failed (%s)", type(error).__name__)
        return False
    print(
        f"Tiles: {tiles['junctions_ok']}/{tiles['junctions_total']} junctions, "
        f"{tiles['tiles_fetched']} tiles, {len(tiles['errors'])} errors"
    )
    return tiles["junctions_ok"] > 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Run one traffic data collection.")
    parser.add_argument(
        "--trigger",
        default="manual",
        choices=["manual", "github-actions", "admin-endpoint"],
        help="who started this run (stored in collection_runs)",
    )
    args = parser.parse_args()
    setup_logging()

    try:
        create_indexes()
        summary = run_collection(args.trigger)
    except PyMongoError as error:
        # Only the error type: the full message may contain the cluster address.
        logger.error("MongoDB is unreachable (%s)", type(error).__name__)
        return 1

    print(format_summary(summary))
    tiles_ok = collect_tiles(summary["slot_time"])
    if summary["hotspots_ok"] == 0:
        logger.error("Every hotspot failed; see collection_runs.errors")
        return 1
    if not tiles_ok:
        logger.error("No junction was measured with tiles; see tile_runs.errors")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
