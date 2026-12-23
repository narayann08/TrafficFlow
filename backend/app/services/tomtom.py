"""
tomtom.py: asks TomTom how fast traffic moves at ONE point. Only used by the switched-off
point_collector.py; the traffic on the website comes from flow_tiles.py.

Why a separate module: the rest of the app only uses fetch_flow(lat, lon) and never
sees TomTom's own field names.
Temporary problems (timeouts, 429, 5xx) are retried; every attempt is counted
so collection_runs.tomtom_requests shows the real quota use.
"""

import logging
import threading
import time

import requests

from app.config import settings

logger = logging.getLogger(__name__)

FLOW_URL = "https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json"
REQUEST_TIMEOUT_S = 10
RETRY_WAITS_S = [2, 5]  # wait 2 s, then 5 s -> at most 3 attempts
HTTP_TOO_MANY_REQUESTS = 429
HTTP_SERVER_ERRORS = range(500, 600)

_request_count = 0  # requests sent since the last reset_request_count()
_count_lock = threading.Lock()


class TomTomError(Exception):
    """A TomTom request failed. The message never contains the API key."""


class TomTomRetryableError(TomTomError):
    """A failure that may go away by itself (timeout, 429, 5xx), so we retry."""


def reset_request_count() -> None:
    """Start counting requests from zero (called at the start of each collection)."""
    global _request_count
    with _count_lock:
        _request_count = 0


def request_count() -> int:
    """How many requests were sent since the last reset, retries included."""
    with _count_lock:
        return _request_count


def fetch_flow(lat: float, lon: float) -> dict:
    """Live speed data for the road at (lat, lon), with up to 3 attempts."""
    last_error = None
    for attempt, wait_s in enumerate([0, *RETRY_WAITS_S], start=1):
        time.sleep(wait_s)
        try:
            return _fetch_flow_once(lat, lon)
        except TomTomRetryableError as error:
            last_error = error
            logger.warning("TomTom attempt %d failed: %s", attempt, error)
    raise TomTomError(f"TomTom failed after {attempt} attempts: {last_error}")


def _fetch_flow_once(lat: float, lon: float) -> dict:
    """One request to TomTom. Raises TomTomRetryableError for temporary problems."""
    global _request_count
    with _count_lock:
        _request_count += 1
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
        # Timeouts and connection errors: the network may be fine again in a moment.
        raise TomTomRetryableError(
            f"Could not reach TomTom ({type(error).__name__})"
        ) from None

    # Don't use response.raise_for_status(): its message contains the URL WITH our key.
    if (
        response.status_code == HTTP_TOO_MANY_REQUESTS
        or response.status_code in HTTP_SERVER_ERRORS
    ):
        raise TomTomRetryableError(f"TomTom returned HTTP {response.status_code}")
    if response.status_code != 200:
        # 400/403/404: a bad point or a bad key. Retrying won't help.
        raise TomTomError(f"TomTom returned HTTP {response.status_code}")
    try:
        return parse_flow(response.json())
    except (ValueError, KeyError, TypeError) as error:
        raise TomTomError(f"TomTom returned unreadable data ({type(error).__name__})") from None


def parse_flow(body: dict) -> dict:
    """Rename TomTom's fields to our snake_case names with units."""
    data = body["flowSegmentData"]
    return {
        "current_speed_kmph": data["currentSpeed"],
        "free_flow_speed_kmph": data["freeFlowSpeed"],
        "current_travel_time_s": data["currentTravelTime"],
        "free_flow_travel_time_s": data["freeFlowTravelTime"],
        "confidence": data["confidence"],
        "road_closure": data["roadClosure"],
        "frc": data["frc"],
        # only for check_apis.py (map check); the collector does not store it
        "segment_coordinates": data["coordinates"]["coordinate"],
    }
