"""
admin.py: protected endpoints for maintenance. For now: POST /api/admin/collect.

Who calls this:  cron-job.org every 30 min, ONLY if GitHub Actions schedules
                 can't run (fallback scheduler), or you, for a quick test.
Why it exists:   a second way to trigger a collection without GitHub.
Needs the header X-Admin-Token. If ADMIN_TOKEN is empty, admin is disabled (always 401).
"""

import secrets

from fastapi import APIRouter, Header
from fastapi.responses import JSONResponse

from app.config import settings
from app.services.collector import run_collection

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
    """Run one collection now and return its collection_runs summary."""
    if not token_is_valid(x_admin_token):
        return unauthorized()
    return run_collection("admin-endpoint")
