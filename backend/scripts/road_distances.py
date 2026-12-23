"""road_distances.py: the road distance between every two junctions, for trip times.

    python -m scripts.road_distances          show the distances, change nothing
    python -m scripts.road_distances --write  save them to data/road_distances.json

Run it again only when data/tile_junctions.json changes. It asks OSRM's public demo
server (OpenStreetMap roads; at most one request a second, non-commercial use) five
times: once for the junctions' own points and once for each point 60 m around them.
A point on a flyover or one side of a divided road can only be left in one direction,
which looks like a long detour, so the shortest distance of all is kept.
"""

import argparse
import json
import time

import requests

from app.hotspots import DATA_DIR, load_hotspots

URL = "https://router.project-osrm.org/table/v1/driving/"
OUT = DATA_DIR / "road_distances.json"
SHIFT = 0.00055  # about 60 m, in degrees
SHIFTS = [(0, 0), (SHIFT, 0), (-SHIFT, 0), (0, SHIFT), (0, -SHIFT)]


def ask_osrm(junctions: list[dict], north: float, east: float) -> list[list[float]]:
    """Metres from every junction to every other, with all points moved a little."""
    points = ";".join(f"{j['lon'] + east:.6f},{j['lat'] + north:.6f}" for j in junctions)
    response = requests.get(
        URL + points,
        params={"annotations": "distance"},
        headers={"User-Agent": "junction-distance-table/1.0"},
        timeout=60,
    )
    response.raise_for_status()
    return response.json()["distances"]


def shortest_km(tables: list[list[list[float]]]) -> list[list[float]]:
    """The shortest of all tables and both directions, in km, the same both ways."""
    size = range(len(tables[0]))
    return [
        [
            round(min(min(t[a][b], t[b][a]) for t in tables) / 1000, 2) if a != b else 0
            for b in size
        ]
        for a in size
    ]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--write", action="store_true", help="save the distances")
    args = parser.parse_args()

    junctions = load_hotspots()
    tables = []
    for north, east in SHIFTS:
        tables.append(ask_osrm(junctions, north, east))
        time.sleep(1.5)
    km = shortest_km(tables)
    ids = [j["id"] for j in junctions]
    print(f"{len(ids)} junctions, up to {max(map(max, km))} km apart")
    if not args.write:
        print("Nothing saved. Add --write to save.")
        return

    rows = ",\n".join("    " + json.dumps(row) for row in km)
    OUT.write_text(
        "{\n"
        '  "source": "Road distances in km, from OpenStreetMap by OSRM (scripts/road_distances.py)",\n'
        '  "licence": "(c) OpenStreetMap contributors, ODbL 1.0",\n'
        f'  "junctions": {json.dumps(ids)},\n'
        f'  "km": [\n{rows}\n  ]\n'
        "}\n",
        encoding="utf-8",
        newline="\n",
    )
    print(f"Saved to {OUT.name}")


if __name__ == "__main__":
    main()
