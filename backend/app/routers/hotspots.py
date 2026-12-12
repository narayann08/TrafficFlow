"""
hotspots.py: GET /api/hotspots and GET /api/hotspots/{hotspot_id}.

Who calls this:  the website (junction list, junction detail page).
Why it exists:   tells the website which junctions we monitor and how each one is doing now.
"""

from fastapi import APIRouter

from app.hotspots import load_hotspots, require_hotspot
from app.schemas import HotspotDetail, HotspotList
from app.services import traffic_data

router = APIRouter(prefix="/api/hotspots")


@router.get("", response_model=HotspotList)
def list_hotspots() -> dict:
    """All active junctions (the response model leaves out internal fields)."""
    return {"hotspots": load_hotspots(active_only=True)}


@router.get("/{hotspot_id}", response_model=HotspotDetail)
def hotspot_detail(hotspot_id: str) -> dict:
    """One junction plus its latest reading (null if nothing was collected yet)."""
    hotspot = require_hotspot(hotspot_id)
    return {"hotspot": hotspot, "latest": traffic_data.get_latest_reading(hotspot_id)}
