"""
traffic.py: live status, today's city curve, history and weekly patterns for the website.

Who calls this:  the website (Live page, junction detail charts, heatmap).
Why it exists:   serves what the collector saved. It never calls TomTom.
"""

from fastapi import APIRouter, Query

from app.hotspots import require_hotspot
from app.schemas import CityDayResponse, HistoryResponse, LiveResponse, PatternResponse
from app.services import traffic_data
from app.services.city_day import get_city_day

router = APIRouter(prefix="/api/traffic")

MAX_HISTORY_HOURS = 168  # 7 days
MAX_PATTERN_WEEKS = 12


# /live and /city/day must be declared BEFORE /{hotspot_id}/..., or they would be read as hotspot ids.
@router.get("/live", response_model=LiveResponse)
def live() -> dict:
    """Latest status of every junction (worst first) plus a city summary."""
    return traffic_data.get_live_overview()


@router.get("/city/day", response_model=CityDayResponse)
def city_day() -> dict:
    """The city average for each half hour today, and the usual for this weekday."""
    return get_city_day()


@router.get("/{hotspot_id}/history", response_model=HistoryResponse)
def history(
    hotspot_id: str, hours: int = Query(24, ge=1, le=MAX_HISTORY_HOURS)
) -> dict:
    """Readings of one junction for the last `hours` hours, oldest first."""
    require_hotspot(hotspot_id)
    return {
        "hotspot_id": hotspot_id,
        "hours": hours,
        "points": traffic_data.get_history(hotspot_id, hours),
    }


@router.get("/{hotspot_id}/pattern", response_model=PatternResponse)
def pattern(hotspot_id: str, weeks: int = Query(4, ge=1, le=MAX_PATTERN_WEEKS)) -> dict:
    """A junction's usual week: average congestion by IST day and hour, before today."""
    require_hotspot(hotspot_id)
    return traffic_data.get_weekly_pattern(hotspot_id, weeks)
