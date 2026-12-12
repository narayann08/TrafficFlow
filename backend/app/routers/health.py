"""
health.py: GET /api/health: "is the backend alive and can it reach the database?"

Used by the website's status badge, the keep-alive pinger and Render's health check.
"""

from datetime import UTC, datetime

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app import db

router = APIRouter()


@router.get("/api/health")
def health() -> JSONResponse:
    """Answer 200 if MongoDB replies to a ping, otherwise 503 (the server itself keeps running)."""
    database_ok = db.ping()
    body = {
        "status": "ok" if database_ok else "down",
        "time": datetime.now(UTC).isoformat(),
        "db": "connected" if database_ok else "unreachable",
    }
    return JSONResponse(body, status_code=200 if database_ok else 503)
