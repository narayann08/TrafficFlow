"""
forecast.py: GET /api/forecast/best-time and GET /api/forecast/{hotspot_id}.

Who calls this:  the website (junction page forecast chart, the /plan trip planner).
Why it exists:   turns the loaded model into a day of 30-minute forecasts. It never calls TomTom.
"""

import re
from datetime import date

from fastapi import APIRouter, Query

from app.config import settings
from app.errors import ApiError
from app.hotspots import get_hotspot, require_hotspot
from app.schemas import BestTimeResponse, ForecastResponse
from app.services import predictor, trips
from app.timeutil import today_local

router = APIRouter(prefix="/api/forecast")

MAX_ROUTE_HOTSPOTS = 3
HHMM = re.compile(r"([01][0-9]|2[0-3]):([0-5][0-9])")


def _on_slot_boundary(value: str) -> bool:
    match = HHMM.fullmatch(value)
    return match is not None and int(match.group(2)) % settings.collect_interval_min == 0


def parse_date(value: str | None) -> date:
    """The requested IST date (default today), checked against the allowed range."""
    if value is None:
        local_date = today_local()
    else:
        try:
            local_date = date.fromisoformat(value)
        except ValueError:
            raise ApiError(
                400, "INVALID_PARAMETER", "date must be YYYY-MM-DD."
            ) from None
    predictor.check_date(local_date)
    return local_date


def parse_hotspots(value: str) -> list[str]:
    """1-3 known junction ids, comma-separated, without repeats."""
    ids = list(dict.fromkeys(part.strip() for part in value.split(",") if part.strip()))
    if not 1 <= len(ids) <= MAX_ROUTE_HOTSPOTS:
        raise ApiError(400, "INVALID_PARAMETER", "Choose 1 to 3 junctions.")
    unknown = [hotspot_id for hotspot_id in ids if get_hotspot(hotspot_id) is None]
    if unknown:
        raise ApiError(400, "INVALID_PARAMETER", f"Unknown junction: {unknown[0]}.")
    return ids


def check_window(start: str, end: str) -> None:
    """from/to are IST HH:MM on collection-slot boundaries, from before to; to may be 24:00."""
    if not _on_slot_boundary(start) or not (_on_slot_boundary(end) or end == "24:00"):
        raise ApiError(
            400,
            "INVALID_PARAMETER",
            f"from and to must be HH:MM on {settings.collect_interval_min}-minute steps.",
        )
    if start >= end:
        raise ApiError(400, "INVALID_PARAMETER", "from must be earlier than to.")


# /best-time must be declared BEFORE /{hotspot_id}, or "best-time" would be read as an id.
@router.get("/best-time", response_model=BestTimeResponse)
def best_time(
    hotspots: str = Query(..., description="1-3 comma-separated junction ids"),
    date_param: str | None = Query(None, alias="date"),
    start: str = Query("06:00", alias="from"),
    end: str = Query("22:00", alias="to"),
) -> dict:
    """The freest and the busiest time to pass 1-3 junctions on one day."""
    hotspot_ids = parse_hotspots(hotspots)
    check_window(start, end)
    return trips.best_time(hotspot_ids, parse_date(date_param), start, end)


@router.get("/{hotspot_id}", response_model=ForecastResponse)
def forecast(
    hotspot_id: str, date_param: str | None = Query(None, alias="date")
) -> dict:
    """48 half-hour forecasts for one junction and day, with the readings so far."""
    require_hotspot(hotspot_id)
    return predictor.forecast_day(hotspot_id, parse_date(date_param))
