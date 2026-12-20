"""
admin.py: protected endpoints for maintenance.

  POST /api/admin/collect       run one collection now. Called by cron-job.org ONLY if
                                GitHub Actions can't run (fallback), or by you, to test.
  POST /api/admin/reload-model  load the newest champion now. Called by train.yml after
                                training (the API also notices a new one within 10 min).
Needs the header X-Admin-Token. If ADMIN_TOKEN is empty, admin is disabled (always 401).
"""

import secrets

from fastapi import APIRouter, Header
from fastapi.responses import JSONResponse

from app.config import settings
from app.services import predictor
from app.services.collector import run_collection
from app.services.tile_collector import run_tile_collection

router = APIRouter(prefix="/api/admin")


def token_is_valid(given_token: str) -> bool:
    """True only if ADMIN_TOKEN is set and the given token matches it."""
    if not settings.admin_token:
        return False
    # compare_digest takes the same time for any wrong token (no timing hints)
    return secrets.compare_digest(given_token, settings.admin_token)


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
def collect(x_admin_token: str = Header(default="")) -> dict | JSONResponse:
    """Run one collection now, tiles included, and return both run summaries."""
    if not token_is_valid(x_admin_token):
        return unauthorized()
    summary = run_collection("admin-endpoint")
    return {**summary, "tiles": run_tile_collection(summary["slot_time"])}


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
