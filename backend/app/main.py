"""
main.py: creates the FastAPI app: settings, CORS, error handlers and all routers.

Run locally (from the backend/ folder):  uvicorn app.main:app --reload
"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError

from app.config import settings
from app.db import close_db, create_indexes
from app.errors import register_error_handlers
from app.protection import protect
from app.routers import admin, forecast, health, hotspots, model, traffic
from app.services import predictor

logging.basicConfig(
    level=settings.log_level.upper(),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
# urllib3's DEBUG lines contain full request URLs, including the TomTom key.
logging.getLogger("urllib3").setLevel(logging.WARNING)

logger = logging.getLogger(__name__)


def parse_cors_origins(raw: str) -> list[str]:
    """Comma-separated allowed origins, trimmed and without trailing slashes."""
    return [origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()]


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Create the indexes and load the forecast model; start anyway if either fails."""
    try:
        create_indexes()
    except (PyMongoError, RuntimeError) as error:
        logger.warning("Could not create indexes at startup: %s", type(error).__name__)
    try:
        predictor.reload()
    except Exception as error:  # noqa: BLE001 - forecasts retry on the next request
        logger.warning("Could not load the forecast model: %s", type(error).__name__)
    yield
    close_db()


app = FastAPI(title="TrafficFlow API", version="2.1.0", lifespan=lifespan)
register_error_handlers(app)


# Added BEFORE CORSMiddleware so CORSMiddleware stays outermost and still attaches
# Access-Control-Allow-Origin to 500 JSON responses.
@app.middleware("http")
async def catch_unexpected_errors(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception:
        logger.exception("Unexpected error on %s", request.url.path)
        return JSONResponse(
            {
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": "Something went wrong on our side.",
                }
            },
            status_code=500,
        )


app.middleware("http")(protect)  # inside CORS, so the website can read a 429 too
app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=parse_cors_origins(settings.cors_origins),
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(hotspots.router)
app.include_router(traffic.router)
app.include_router(forecast.router)
app.include_router(model.router)
app.include_router(admin.router)
