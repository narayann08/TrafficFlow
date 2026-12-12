"""
timeutil.py: tiny time helpers shared by the API services.

Who calls this:  services/traffic_data.py
Why it exists:   all times are stored in UTC and shown in IST; these two helpers are
                 the only places that convert or compare, so the rules stay in one spot.
"""

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from app.config import settings


def _as_utc(moment: datetime) -> datetime:
    """Give a datetime a UTC timezone if it has none (we always store UTC)."""
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def to_local_hhmm(moment: datetime) -> str:
    """Show a UTC time as IST "HH:MM". Example: 12:30 UTC -> "18:00"."""
    return _as_utc(moment).astimezone(ZoneInfo(settings.timezone)).strftime("%H:%M")


def minutes_since(moment: datetime) -> int:
    """Whole minutes between `moment` and now."""
    return int((datetime.now(UTC) - _as_utc(moment)).total_seconds() // 60)
