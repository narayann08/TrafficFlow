"""
main.py: creates the FastAPI app: settings, CORS, error handlers and all routers.

Run locally (from the backend/ folder):  uvicorn app.main:app --reload
"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pymongo.errors import PyMongoError

from app.config import settings
from app.db import create_indexes
from app.errors import register_error_handlers
from app.routers import admin, forecast, health, hotspots, model, traffic
from app.services import predictor

logging.basicConfig(
    level=settings.log_level, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
)
# urllib3's DEBUG lines contain full request URLs, including the TomTom key.
logging.getLogger("urllib3").setLevel(logging.WARNING)

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Create the indexes and load the forecast model; start anyway if either fails."""
    try:
        create_indexes()
    except PyMongoError as error:
        logger.warning("Could not create indexes at startup: %s", type(error).__name__)
    try:
        predictor.reload()
    except Exception as error:  # noqa: BLE001 - forecasts retry on the next request
        logger.warning("Could not load the forecast model: %s", type(error).__name__)
    yield


app = FastAPI(title="TrafficFlow API", version="2.0.0", lifespan=lifespan)
register_error_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",")],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(hotspots.router)
app.include_router(traffic.router)
app.include_router(forecast.router)
app.include_router(model.router)
app.include_router(admin.router)
