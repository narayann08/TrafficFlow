"""
check_apis.py: proves every data source works: TomTom for each hotspot, Open-Meteo
weather, and upcoming special days. Prints a human-readable table.

Who calls this:  you, by hand: python -m scripts.check_apis   (run from backend/)
Why it exists:   to verify hotspots on a map and to catch API problems before
                 we automate anything. Uses 1 TomTom request per hotspot checked.
"""

import argparse
import json
import sys
from datetime import timedelta
from pathlib import Path

from app.hotspots import load_point_hotspots
from app.services import days, tomtom
from app.services.tomtom import TomTomError, fetch_flow
from app.services.weather import WeatherError, fetch_current_weather
from app.timeutil import today_local

GEOJSON_FILE = (
    Path(__file__).resolve().parent.parent / "data_exports" / "segments.geojson"
)
UPCOMING_DAYS_WINDOW = 400  # look this far ahead for special days
MAX_UPCOMING_SHOWN = 8


def _ratio(flow: dict) -> float:
    """Current speed divided by free-flow speed (1.0 = empty road)."""
    free_flow = flow["free_flow_speed_kmph"]
    return flow["current_speed_kmph"] / free_flow if free_flow > 0 else 0.0


def check_hotspots(hotspots: list[dict]) -> tuple[dict[str, dict], int]:
    """Ask TomTom about each hotspot and print one table row each.

    Returns (flows by hotspot id, number of requests made).
    """
    tomtom.reset_request_count()
    print(f"TomTom: {len(hotspots)} hotspots")
    print(f"{'id':<26}{'frc':<6}{'speed':>6}{'free':>6}{'ratio':>7}{'conf':>6}  closed")
    flows: dict[str, dict] = {}
    for hotspot in hotspots:
        try:
            flow = fetch_flow(hotspot["lat"], hotspot["lon"])
        except TomTomError as error:
            print(f"{hotspot['id']:<26}ERROR: {error}")
            continue
        flows[hotspot["id"]] = flow
        closed = "yes" if flow["road_closure"] else "no"
        print(
            f"{hotspot['id']:<26}{flow['frc']:<6}{flow['current_speed_kmph']:>6.1f}"
            f"{flow['free_flow_speed_kmph']:>6.1f}{_ratio(flow):>7.3f}"
            f"{flow['confidence']:>6.2f}  {closed}"
        )
    return flows, tomtom.request_count()


def print_weather() -> None:
    """Print one line with the current weather."""
    try:
        weather = fetch_current_weather()
    except WeatherError as error:
        print(f"Weather (Open-Meteo): ERROR: {error}")
        return
    print(
        f"Weather (Open-Meteo): {weather['temperature_c']} °C, "
        f"rain {weather['rain_mm']} mm, code {weather['weather_code']}"
    )


def print_upcoming_special_days() -> None:
    """Print the next few holidays / local events."""
    today = today_local()
    found = []
    for offset in range(UPCOMING_DAYS_WINDOW):
        day = today + timedelta(days=offset)
        name = days.special_day_name(day)
        if name:
            kind = (
                "holiday" if days.is_public_holiday(day) else days.special_day_type(day)
            )
            found.append(f"{day} {name} ({kind})")
    print("Upcoming special days: " + ", ".join(found[:MAX_UPCOMING_SHOWN]))


def write_geojson(hotspots: list[dict], flows: dict[str, dict]) -> None:
    """Save matched road segments as GeoJSON so they can be checked on geojson.io."""
    features = []
    for hotspot in hotspots:
        flow = flows.get(hotspot["id"])
        if flow is None:
            continue
        line = [[c["longitude"], c["latitude"]] for c in flow["segment_coordinates"]]
        features.append(
            {
                "type": "Feature",
                "properties": {"id": hotspot["id"], "frc": flow["frc"]},
                "geometry": {"type": "LineString", "coordinates": line},
            }
        )
        # the point we asked about, so you can see how far it is from the segment
        features.append(
            {
                "type": "Feature",
                "properties": {"id": hotspot["id"] + " (our point)"},
                "geometry": {
                    "type": "Point",
                    "coordinates": [hotspot["lon"], hotspot["lat"]],
                },
            }
        )
    GEOJSON_FILE.parent.mkdir(exist_ok=True)
    GEOJSON_FILE.write_text(
        json.dumps({"type": "FeatureCollection", "features": features}),
        encoding="utf-8",
    )
    print(f"Wrote {GEOJSON_FILE}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Check TomTom, weather and special days."
    )
    parser.add_argument("--hotspot", help="check only this hotspot id")
    parser.add_argument(
        "--geojson", action="store_true", help="also write segments.geojson"
    )
    args = parser.parse_args()

    if args.hotspot:
        hotspots = [h for h in load_point_hotspots() if h["id"] == args.hotspot]
        if not hotspots:
            sys.exit(f"Unknown hotspot id: {args.hotspot}")
    else:
        hotspots = load_point_hotspots()

    flows, requests_used = check_hotspots(hotspots)
    print_weather()
    print_upcoming_special_days()
    if args.geojson:
        write_geojson(hotspots, flows)
    print(f"TomTom requests used by this run: {requests_used}")


if __name__ == "__main__":
    main()
