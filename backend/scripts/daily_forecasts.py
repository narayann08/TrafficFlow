"""
daily_forecasts.py: scores yesterday's saved forecasts and saves today's, once a day.

Who calls this:  .github/workflows/collect.yml after every collection (every 30 min).
                 It only does work when something is due, so the first run after
                 midnight IST does the job and the other 47 runs finish in a second.
                 By hand (run from backend/):
                   python -m scripts.daily_forecasts                     whatever is due
                   python -m scripts.daily_forecasts --score 2027-01-20  re-score one day
                   python -m scripts.daily_forecasts --snapshot 2027-01-21
Why it exists:   tracked accuracy (Phase 7) without relying on GitHub's own cron,
                 which rarely fires for this repo; the collector run is reliable.
"""

import argparse
import logging
import sys
from datetime import date, timedelta

from app.config import settings
from app.db import create_indexes
from app.services import accuracy
from app.timeutil import today_local

logger = logging.getLogger(__name__)


def print_score(score: dict | None, day: date) -> None:
    if score is None:
        print(f"{day}: nothing to score (no saved forecasts or no readings).")
        return
    print(
        f"{day}: {score['n_slots']} slots, level right {score['level_accuracy']:.0%} "
        f"(baseline {score['baseline_level_accuracy']:.0%}), "
        f"error {score['mae_ratio']:.3f} (baseline {score['baseline_mae_ratio']:.3f})"
    )


def run_due() -> None:
    """Score yesterday if not scored yet, then save today's forecasts if not saved yet."""
    today = today_local()
    yesterday = today - timedelta(days=1)
    if accuracy.has_snapshot(yesterday) and not accuracy.has_score(yesterday):
        print_score(accuracy.score_day(yesterday), yesterday)
    if not accuracy.has_snapshot(today):
        saved = accuracy.snapshot_day(today)
        print(f"{today}: saved {saved} forecast slots.")
    else:
        print("Nothing due.")


def main() -> int:
    parser = argparse.ArgumentParser(description="Save and score daily forecasts.")
    parser.add_argument(
        "--score", type=date.fromisoformat, help="re-score this IST date"
    )
    parser.add_argument(
        "--snapshot", type=date.fromisoformat, help="save forecasts for this IST date"
    )
    args = parser.parse_args()
    logging.basicConfig(
        level=settings.log_level, format="%(levelname)s %(name)s: %(message)s"
    )
    logging.getLogger("urllib3").setLevel(logging.WARNING)
    create_indexes()
    if args.score:
        print_score(accuracy.score_day(args.score), args.score)
    if args.snapshot:
        print(
            f"{args.snapshot}: saved {accuracy.snapshot_day(args.snapshot)} forecast slots."
        )
    if not (args.score or args.snapshot):
        run_due()
    return 0


if __name__ == "__main__":
    sys.exit(main())
