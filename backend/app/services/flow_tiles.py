"""
flow_tiles.py: measures traffic on the roads right around a junction, using
TomTom's traffic map tiles (one tile covers many junctions at once).

Who calls this:  services/tile_collector.py
Why it exists:   TomTom's per-point answers average a road that can be 17 km long,
                 which hides jams at the junction itself. Tiles split roads into
                 pieces, so we keep only the metres inside a small circle.

The part to understand is travel_time_ratio() at the end: it turns the pieces of road
into the one number everything else is built on. The rest is map geometry.
"""

import logging
import math
import time
from itertools import pairwise

import mapbox_vector_tile
import requests

from app.config import settings
from app.services.tomtom import TomTomError

logger = logging.getLogger(__name__)

TILE_URL = "https://api.tomtom.com/traffic/map/4/tile/flow/relative/{z}/{x}/{y}.pbf"
ZOOM = 12  # 12 tiles cover the city; closer zooms gave the same scores
ATTEMPTS = 2
RETRY_WAIT_S = 3  # before the second attempt, so a "too many requests" can clear
HTTP_TOO_MANY_REQUESTS = 429
REQUEST_TIMEOUT_S = 8
EARTH_CIRCUMFERENCE_M = 40_075_016.7
RADIUS_M = 250  # roads further than this from the junction do not count
STEP_M = 5  # roads are measured in steps of about this length
SLOWEST_SHARE = 0.25  # slowest_average() looks at the slowest quarter of the road
MIN_RATIO = 0.05  # a standstill counts as this, so the travel time stays finite
MAIN_ROADS = {
    "Motorway",
    "International road",
    "Major road",
    "Secondary road",
    "Connecting road",
    "Major local road",
}

Tile = tuple[int, int]  # (x, y) at ZOOM
Point = tuple[float, float]


def tile_position(lat: float, lon: float) -> Point:
    """Where a place is on the tile grid: 2874.25 = a quarter into tile 2874."""
    lat_rad = math.radians(lat)
    x = (lon + 180) / 360 * 2**ZOOM
    y = (1 - math.asinh(math.tan(lat_rad)) / math.pi) / 2 * 2**ZOOM
    return x, y


def tile_width_m(lat: float) -> float:
    """Width of one tile in metres (tiles shrink away from the equator)."""
    return EARTH_CIRCUMFERENCE_M * math.cos(math.radians(lat)) / 2**ZOOM


def tiles_around(lat: float, lon: float) -> set[Tile]:
    """The tiles touched by the junction's circle (more than one near a tile edge)."""
    x, y = tile_position(lat, lon)
    radius = RADIUS_M / tile_width_m(lat)
    return {
        (tile_x, tile_y)
        for tile_x in range(int(x - radius), int(x + radius) + 1)
        for tile_y in range(int(y - radius), int(y + radius) + 1)
    }


def fetch_tile(tile: Tile) -> list[dict]:
    """Download one tile and return its road lines. Raises TomTomError (never with our key).

    A dropped connection, 429 or 5xx is tried again after a pause; a bad key or tile
    (other 4xx) is not, and neither is a tile that downloads but can't be read.
    """
    url = TILE_URL.format(z=ZOOM, x=tile[0], y=tile[1])
    problem = ""
    for attempt in range(ATTEMPTS):
        if attempt:
            time.sleep(RETRY_WAIT_S)
        try:
            response = requests.get(
                url, params={"key": settings.tomtom_api_key}, timeout=REQUEST_TIMEOUT_S
            )
        except requests.RequestException as error:
            problem = type(error).__name__
            continue
        if response.status_code == 200:
            return read_tile(response.content, tile)
        # Don't use raise_for_status(): its message contains the URL WITH our key.
        problem = f"HTTP {response.status_code}"
        if not is_worth_retrying(response.status_code):
            break
    raise TomTomError(f"Tile {tile[0]}/{tile[1]} failed: {problem}")


def is_worth_retrying(status_code: int) -> bool:
    """Too many requests and server errors pass; a bad key or tile does not."""
    return status_code == HTTP_TOO_MANY_REQUESTS or status_code >= 500


def read_tile(content: bytes, tile: Tile) -> list[dict]:
    """parse_tile, with an unreadable tile reported as a failed tile (TomTomError).

    The collector skips the junctions of a failed tile, so one bad tile never costs
    the other junctions their reading.
    """
    try:
        return parse_tile(content)
    except Exception as error:  # noqa: BLE001 - any decoding problem means "no tile"
        raise TomTomError(
            f"Tile {tile[0]}/{tile[1]} could not be read: {type(error).__name__}"
        ) from None


def parse_tile(content: bytes) -> list[dict]:
    """Decode a tile into main-road lines, with points as 0..1 positions in the tile.

    A road without a finite numeric traffic level or line geometry is left out.
    """
    lines = []
    layers = mapbox_vector_tile.decode(content, default_options={"y_coord_down": True})
    for layer in layers.values():
        extent = layer["extent"]
        for feature in layer["features"]:
            properties = feature["properties"]
            level = properties.get("traffic_level")
            parts = line_parts(feature["geometry"])
            is_main_road = properties.get("road_type") in MAIN_ROADS
            if not is_main_road or not is_number(level) or not parts:
                continue
            lines.append(
                {
                    "road_type": properties["road_type"],
                    "ratio": round(float(level), 2),
                    "closed": bool(properties.get("road_closure")),
                    "parts": [
                        [(px / extent, py / extent) for px, py in part]
                        for part in parts
                    ],
                }
            )
    return lines


def is_number(value: object) -> bool:
    """A real, finite number (Python counts True and False as numbers; we don't)."""
    if isinstance(value, bool) or not isinstance(value, int | float):
        return False
    return math.isfinite(value)


def line_parts(geometry: dict) -> list:
    """The line(s) of a road as lists of points. Empty for anything that isn't a line."""
    if geometry.get("type") == "LineString":
        return [geometry["coordinates"]]
    if geometry.get("type") == "MultiLineString":
        return geometry["coordinates"]
    return []


def metres_inside(start: Point, end: Point, centre: Point, width_m: float) -> float:
    """How many metres of a straight line are in this tile AND in the junction's circle."""
    # Quick bounding-box skip: most roads in a ~9 km tile are kilometres from the junction.
    radius = RADIUS_M / width_m
    if (
        max(start[0], end[0]) < centre[0] - radius
        or min(start[0], end[0]) > centre[0] + radius
        or max(start[1], end[1]) < centre[1] - radius
        or min(start[1], end[1]) > centre[1] + radius
    ):
        return 0.0
    length_m = math.dist(start, end) * width_m
    steps = max(1, math.ceil(length_m / STEP_M))
    inside = 0
    for step in range(steps):
        share = (step + 0.5) / steps
        x = start[0] + (end[0] - start[0]) * share
        y = start[1] + (end[1] - start[1]) * share
        # Tiles repeat a little of their neighbours' roads: skip it, or it counts twice.
        in_tile = 0 <= x < 1 and 0 <= y < 1
        if in_tile and math.dist((x, y), centre) * width_m <= RADIUS_M:
            inside += 1
    return length_m * inside / steps


def roads_near(lat: float, lon: float, tiles: dict[Tile, list[dict]]) -> list[dict]:
    """Main-road metres inside the circle, summed per road type and speed ratio."""
    x, y = tile_position(lat, lon)
    width_m = tile_width_m(lat)
    totals: dict[tuple, float] = {}
    for tile in tiles_around(lat, lon):
        centre = (x - tile[0], y - tile[1])
        for line in tiles[tile]:
            metres = sum(
                metres_inside(start, end, centre, width_m)
                for part in line["parts"]
                for start, end in pairwise(part)
            )
            if metres > 0:
                key = (line["road_type"], line["ratio"], line["closed"])
                totals[key] = totals.get(key, 0) + metres
    return [
        {"road_type": road_type, "ratio": ratio, "closed": closed, "metres": round(m)}
        for (road_type, ratio, closed), m in sorted(totals.items())
        if round(m) > 0
    ]


def closure_is_nearby(lat: float, lon: float) -> bool:
    """False only if the tiles show open main roads here and not one closed metre."""
    tiles = {tile: fetch_tile(tile) for tile in tiles_around(lat, lon)}
    roads = roads_near(lat, lon, tiles)
    return not roads or any(road["closed"] for road in roads)


def travel_time_ratio(roads: list[dict]) -> float | None:
    """THE number of this project: time to drive these roads when empty / time it takes now.

    0.5 means the drive takes twice as long. Example: 300 m at 90% of the empty-road
    speed and 200 m at 40%.
        empty:  300 + 200              = 500
        now:    300 / 0.9 + 200 / 0.4  = 833
        ratio:  500 / 833              = 0.60
    A plain average of the speeds would say 0.70. It is too kind: a jam costs more
    time than a fast road wins back. (Dividing like this is a harmonic mean.)
    """
    open_roads = [road for road in roads if not road["closed"]]
    time_empty = sum(road["metres"] for road in open_roads)
    if time_empty <= 0:
        return None
    time_now = sum(
        road["metres"] / max(road["ratio"], MIN_RATIO) for road in open_roads
    )
    return round(min(time_empty / time_now, 1.0), 3)


def slowest_average(roads: list[dict], share: float = SLOWEST_SHARE) -> float | None:
    """Average ratio of the slowest `share` of the open road. share=1 averages all of it."""
    open_roads = sorted((r for r in roads if not r["closed"]), key=lambda r: r["ratio"])
    wanted_m = sum(road["metres"] for road in open_roads) * share
    if wanted_m <= 0:
        return None
    left_m = wanted_m
    total = 0.0
    for road in open_roads:
        used_m = min(road["metres"], left_m)
        total += road["ratio"] * used_m
        left_m -= used_m
    return round(total / wanted_m, 3)
