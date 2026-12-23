"""
health.py: GET /api/health: "is the backend alive, can it reach the database, is the data fresh?"

Who calls this:  the website's status badge, the keep-alive pinger and Render's health check.
Why it exists:   one place to see whether collecting still works. Rules (see api.md):
                 DB down -> 503 "down"; DB up but stale data -> "degraded"; otherwise "ok".
"""

import logging
from datetime import UTC, datetime

from fastapi import APIRouter, Response

from app import db
from app.schemas import HealthResponse
from app.services import predictor, traffic_data

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get(
    "/api/health", response_model=HealthResponse, response_model_exclude_unset=True
)
def health(response: Response) -> dict:
    """Answer 200 if MongoDB replies, otherwise 503 (the server itself keeps running).

    exclude_unset drops the `data` block when the database is down, but keeps
    real nulls such as last_slot_time before the first reading.
    """
    now = datetime.now(UTC)
    if not db.ping():
        response.status_code = 503
        return {"status": "down", "time": now, "db": "unreachable"}
    try:
        predictor.ensure_current()
    except Exception as error:  # noqa: BLE001 - health still answers with current state
        logger.warning("Could not refresh model state on health check: %s", type(error).__name__)
    data = traffic_data.get_data_status()
    return {
        "status": "ok" if data["is_fresh"] else "degraded",
        "time": now,
        "db": "connected",
        "data": data,
        "model": predictor.status(),
    }
