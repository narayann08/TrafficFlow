"""
collector.py: starts ONE data collection: works out which half hour it is for, saves
the weather, and writes a log of the run. The traffic itself is measured right after
this, by tile_collector.py.

Who calls this:  scripts/collect_once.py (GitHub Actions, every 30 min)
                 routers/admin.py (POST /api/admin/collect, fallback)
Why it exists:   the ML models need a long, clean history of real readings.
"""

import logging
from datetime import UTC, datetime

from pymongo.database import Database

from app.config import settings
from app.db import get_db
from app.services import point_collector, tomtom, weather

logger = logging.getLogger(__name__)


def round_down_to_slot(moment: datetime, interval_min: int) -> datetime:
    """Round a time down to the start of its slot. Example: 10:43 (30-min slots) -> 10:30."""
    minute = (moment.minute // interval_min) * interval_min
    return moment.replace(minute=minute, second=0, microsecond=0)


def save_weather(database: Database, slot_time: datetime) -> bool:
    """Fetch the current weather and upsert it for this slot. True if it worked."""
    try:
        document = weather.fetch_current_weather()
        document.update(
            slot_time=slot_time,
            fetched_at=datetime.now(UTC),
            source="open-meteo",
        )
        database["weather"].update_one(
            {"slot_time": slot_time}, {"$set": document}, upsert=True
        )
        return True
    except weather.WeatherError as error:
        logger.warning("Weather failed: %s", error)
        return False
    except Exception as error:  # noqa: BLE001 - weather is nice to have; readings still count
        # Only the type: a MongoDB message contains the cluster address, and the logs are public.
        logger.warning("Weather failed: %s", type(error).__name__)
        return False


def run_collection(trigger: str) -> dict:
    """Save the weather and a log entry for this half hour. Returns a run summary.

    The hotspot numbers in the summary stay 0 unless the old point readings are on.
    """
    started_at = datetime.now(UTC)
    slot_time = round_down_to_slot(started_at, settings.collect_interval_min)
    database = get_db()
    tomtom.reset_request_count()  # count only this run's requests (retries included)

    hotspot_count, errors = 0, []
    if settings.collect_point_readings:
        hotspot_count, errors = point_collector.save_hotspots(database, slot_time)
    weather_ok = save_weather(database, slot_time)

    finished_at = datetime.now(UTC)
    summary = {
        "started_at": started_at,
        "finished_at": finished_at,
        "duration_s": round((finished_at - started_at).total_seconds(), 1),
        "slot_time": slot_time,
        "trigger": trigger,
        "hotspots_ok": hotspot_count - len(errors),
        "hotspots_failed": len(errors),
        "errors": errors,
        "tomtom_requests": tomtom.request_count(),
        "weather_ok": weather_ok,
    }
    # insert a copy: insert_one adds an _id we don't want to return
    database["collection_runs"].insert_one(dict(summary))
    logger.info("Collection run saved for slot %s", slot_time.isoformat())
    return summary
