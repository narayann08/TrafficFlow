"""
admin.py: protected endpoints for maintenance.

  POST /api/admin/collect       run one collection now. Called by cron-job.org ONLY if
                                GitHub Actions can't run (fallback), or by you, to test.
  POST /api/admin/reload-model  load the newest champion now. Called by train.yml after
                                training (the API also notices a new one within 10 min).
Needs the header X-Admin-Token. If ADMIN_TOKEN is empty, admin is disabled (always 401).
"""

import secrets
import threading

from fastapi import APIRouter, Header, Response
from fastapi.responses import JSONResponse

from app.config import settings
from app.services import predictor
from app.services.collector import run_collection
from app.services.tile_collector import run_tile_collection

router = APIRouter(prefix="/api/admin")

PLACEHOLDER_TOKEN = "change-me-to-a-long-random-string"
_collect_lock = threading.Lock()


def token_is_valid(given_token: str) -> bool:
    """True only if ADMIN_TOKEN is set (and not the .env.example placeholder) and matches."""
    if not settings.admin_token or settings.admin_token == PLACEHOLDER_TOKEN:
        return False
    # compare_digest takes the same time for any wrong token (no timing hints);
    # as bytes, because it refuses text with letters outside English
    return secrets.compare_digest(given_token.encode(), settings.admin_token.encode())


def unauthorized() -> JSONResponse:
    """The 401 answer in our standard error shape (see api.md: Errors)."""
    return JSONResponse(
        status_code=401,
        content={
            "error": {
                "code": "UNAUTHORIZED",
                "message": "Missing or wrong admin token.",
            }
        },
    )


@router.post("/collect", response_model=None)
def collect(
    response: Response, x_admin_token: str = Header(default="")
) -> dict | JSONResponse:
    """Run one collection now, tiles included, and return both run summaries."""
    if not token_is_valid(x_admin_token):
        return unauthorized()
    if not _collect_lock.acquire(blocking=False):
        return JSONResponse(
            status_code=409,
            content={
                "error": {
                    "code": "COLLECTION_IN_PROGRESS",
                    "message": "A collection run is already in progress.",
                }
            },
        )
    try:
        summary = run_collection("admin-endpoint")
        tiles = run_tile_collection(summary["slot_time"])
    finally:
        _collect_lock.release()
    result = {**summary, "tiles": tiles}
    if tiles["junctions_ok"] == 0:
        response.status_code = 502
    return result


@router.post("/reload-model", response_model=None)
def reload_model(x_admin_token: str = Header(default="")) -> dict | JSONResponse:
    """Load the champion from the database (or refit the baseline) right now."""
    if not token_is_valid(x_admin_token):
        return unauthorized()
    status = predictor.reload()
    return {
        "reloaded": True,
        "version": status["model_version"],
        "method": status["method"],
    }
