"""
production.py: a stop sign in front of the live database for scripts run by hand.

Who calls this:  every script that changes data, before it does so.
Why it exists:   backend/.env on a developer's PC may point at the live database, so a
                 test run could overwrite real readings, scores or the model in use.
                 GitHub Actions is the one place that writes there without asking.
"""

import argparse
import os

from app.config import settings

PRODUCTION_DB = "trafficflow"


def add_production_flag(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--production",
        action="store_true",
        help=f"allow changing the live database ({PRODUCTION_DB}) from this PC",
    )


def may_write(args: argparse.Namespace) -> bool:
    """False, with an explanation, when this run would change live data by accident."""
    if settings.mongodb_db != PRODUCTION_DB or args.production:
        return True
    if os.environ.get("GITHUB_ACTIONS") == "true":
        return True
    print(
        f"Stopped: MONGODB_DB is {PRODUCTION_DB}, the live database, and this script "
        "changes data.\nAdd --production if you mean it, or set "
        "MONGODB_DB=trafficflow_dev to practise."
    )
    return False
