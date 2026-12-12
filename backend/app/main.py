"""
main.py: creates the FastAPI app: settings, CORS, and all routers.

Run locally (from the backend/ folder):  uvicorn app.main:app --reload
"""

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import admin, health

logging.basicConfig(
    level=settings.log_level, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
)
# urllib3's DEBUG lines contain full request URLs, including the TomTom key.
logging.getLogger("urllib3").setLevel(logging.WARNING)

app = FastAPI(title="TrafficFlow API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",")],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(admin.router)
