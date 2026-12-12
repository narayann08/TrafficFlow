"""
tomtom.py: our "traffic provider": asks TomTom how fast traffic moves at a point.

Why a separate module: if we ever switch provider, only this file changes.
The rest of the app only uses fetch_flow(lat, lon).
"""

import requests

from app.config import settings

FLOW_URL = "https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json"
REQUEST_TIMEOUT_S = 10


class TomTomError(Exception):
    """A TomTom request failed. The message never contains the API key."""


def fetch_flow(lat: float, lon: float) -> dict:
    """Return live speed data for the road segment nearest to (lat, lon)."""
    try:
        response = requests.get(
            FLOW_URL,
            params={
                "point": f"{lat},{lon}",
                "unit": "KMPH",
                "key": settings.tomtom_api_key,
            },
            timeout=REQUEST_TIMEOUT_S,
        )
    except requests.RequestException as error:
        raise TomTomError(f"Could not reach TomTom ({type(error).__name__})") from None

    if response.status_code != 200:
        # Don't use response.raise_for_status(): its message contains the URL WITH our key.
        raise TomTomError(f"TomTom returned HTTP {response.status_code}")

    data = response.json()["flowSegmentData"]
    return {
        "current_speed_kmph": data["currentSpeed"],
        "free_flow_speed_kmph": data["freeFlowSpeed"],
        "current_travel_time_s": data["currentTravelTime"],
        "free_flow_travel_time_s": data["freeFlowTravelTime"],
        "confidence": data["confidence"],
        "road_closure": data["roadClosure"],
        "frc": data["frc"],
        # used only for verification
        "segment_coordinates": data["coordinates"]["coordinate"],
    }
