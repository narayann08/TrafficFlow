# Phase 1: Data Sources, API Keys and Hotspots

> **Goal:** Get a TomTom key, **confirm we're allowed to store and use the data**, choose the collection interval from the real quota, pick and verify 10 Ahmedabad junctions, and prove every data source works with one script: `check_apis.py`.

| | |
|---|---|
| **Effort** | 1–2 days (the terms check may need waiting for an email reply) |
| **Needs** | Phase 0 |
| **Unlocks** | Phase 2 (⛔ blocked until the terms check passes) |

---

## 1. Why this phase matters

Everything later depends on **good input data**. A hotspot point placed 50 m off may make TomTom report a quiet side lane instead of the main road. Then months of collected data are useless. Ten minutes of checking each point now saves that.

The **terms check** matters just as much: we must know we're allowed to store TomTom data and build forecasts from it **before** we start collecting.

## 2. Prerequisites

- Phase 0 done (backend runs, `.env` exists).
- Read [reference/data-sources.md](../reference/data-sources.md) once, fully.

## 3. Deliverables

| File / thing | Description |
|---|---|
| TomTom account + `TOMTOM_API_KEY` in `backend/.env` | Live traffic access |
| D-03 "Terms check result" filled in | In [decisions-log.md](../reference/decisions-log.md#d-03-tomtom-as-the-live-traffic-source) |
| `COLLECT_INTERVAL_MIN` decided (30 or 15) | Based on your quota |
| `backend/data/hotspots.json` | 10 active, verified hotspots |
| `backend/data/special_days.csv` | Local events file |
| `backend/app/hotspots.py` | Loads the hotspot list |
| `backend/app/services/tomtom.py` | `fetch_flow(lat, lon)` (basic version, no retries yet) |
| `backend/app/services/weather.py` | `fetch_current_weather()` |
| `backend/app/services/days.py` | `is_public_holiday(day)`, `special_day_type(day)`, `special_day_name(day)` |
| `backend/scripts/check_apis.py` | Prints a live table for all hotspots + weather + upcoming special days |

---

## 4. Steps

### Step 1: Get a TomTom API key

1. Sign up at https://developer.tomtom.com (free, personal/student use).
2. Dashboard → **Keys**. A default key usually exists; otherwise create one. Make sure the **Traffic API** product is enabled for it.
3. Put it in `backend/.env`: `TOMTOM_API_KEY=...`
4. Quick manual test in the browser (replace KEY):

   `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=23.0130,72.5630&unit=KMPH&key=KEY`

   You should see JSON with `currentSpeed` and `freeFlowSpeed`.

> Don't paste that URL into chats, issues or commits. It contains your key.

### Step 2: Terms compliance gate ⛔

Follow the checklist in [data-sources.md §1, "Terms of use"](../reference/data-sources.md#terms-of-use-compliance-gate-must-be-done-in-phase-1):

1. Read TomTom's current developer terms (caching/storage, permitted use, attribution, ML/derived data).
2. Write down answers to the 4 questions.
3. If unclear, email TomTom developer support. A template:

   > Subject: Storing Traffic Flow Segment Data for a non-commercial student forecasting project
   >
   > Hello, we are a team of students building a non-commercial learning project for Ahmedabad, India. We would like to call the Traffic Flow Segment Data API for about 10 fixed points every 30 minutes (≈480 requests/day, within the free tier). We would store the responses privately in our own database, train a model that forecasts congestion levels from them, and show those forecasts plus the latest status on a public website with "© TomTom" attribution. We would never redistribute or export the raw data. Is this allowed under the developer terms for our account? If there are limits (e.g. on how long data may be kept), please let us know. Thank you!

4. Fill in **"Terms check result"** under D-03 in the decisions log: date, what the terms say or what TomTom replied.
5. **Only continue to Phase 2 if the result is "allowed" or "allowed with limits"** (and you've written down how you'll respect the limits).

While you wait for a reply, do Steps 3–7. They only make a handful of requests.

### Step 3: Check your quota and choose the interval

1. TomTom dashboard → usage / plan. Find the free allowance for Traffic Flow non-tile requests.
2. Use the budget table in [data-sources.md §6](../reference/data-sources.md#6-request-budget):
   - Daily allowance of 2,500 → you may choose 15 min (960/day) or stay at 30 min.
   - Monthly allowance of 20,000 → **30 min** (480/day ≈ 14,600/month).
3. Set `COLLECT_INTERVAL_MIN` in `.env` and in your notes. **Don't change it after Phase 5 starts**, because the model's time slots follow it.

### Step 4: Pick and verify 10 hotspots

Start from the ★ candidates in [data-sources.md §7](../reference/data-sources.md#7-ahmedabad-hotspot-candidates). For **each** hotspot:

1. **Place the point.** Open the junction in OpenStreetMap (https://www.openstreetmap.org) or Google Maps. Choose **one direction** of the main road (e.g. "northbound towards Ashram Road"). Click a point **on that carriageway, 50–150 m before the junction**. Copy the latitude/longitude (5 decimals).
2. **Ask TomTom.** Run `python -m scripts.check_apis --hotspot <id>` (after Step 7), or test in the browser like Step 1.
3. **Check the answer:**

   | Check | Good | Bad → move the point |
   |---|---|---|
   | `frc` | `FRC0`–`FRC3` (main roads) | `FRC4`–`FRC6` (minor/local road) |
   | `freeFlowSpeed` | Plausible for the road (≈ 30–70 km/h on city arterials) | 10 km/h (side lane) or 100 km/h (wrong road) |
   | `confidence` (daytime) | ≥ 0.7 | Often low → point may be on a road with little probe data |
   | Matched segment | Runs along the road and direction you chose | Wrong road / flyover / service lane |

4. **See the matched segment on a map.** `check_apis.py --geojson` writes `backend/data_exports/segments.geojson` (ignored by git). Drag that file onto https://geojson.io. The coloured lines are the road segments TomTom matched. Make sure each one is on the intended road.
   - **Flyovers:** SG Highway has flyovers. Decide whether you mean the flyover or the road below, and check which one TomTom matched.
5. Write the final values into `backend/data/hotspots.json` with `"verified_on"` and `"verified_frc"` ([format](../reference/data-model.md#3-hotspots-config-file-not-a-collection)).

**Request cost:** about 2–4 tries per hotspot ≈ 40 requests total. Well within the free tier.

### Step 5: Test Open-Meteo

In the browser, open the "current weather" URL from [data-sources.md §2](../reference/data-sources.md#2-open-meteo-weather). You should see `current.temperature_2m` etc. No key is needed.

### Step 6: Holidays and special days

1. Check the `holidays` library for Gujarat:

   ```python
   import holidays
   gujarat = holidays.country_holidays("IN", subdiv="GJ", years=[2026, 2027])
   for day, name in sorted(gujarat.items()):
       print(day, name)
   ```

   - If `subdiv="GJ"` raises an error, use `holidays.country_holidays("IN", ...)` and put Gujarat-specific days into `special_days.csv`.
   - Compare the list with the official Gujarat government holiday list for 2027 and note any differences.
2. Create `backend/data/special_days.csv` ([format](../reference/data-sources.md#4-special-days-backenddataspecial_dayscsv)). Add Uttarayan now (check the exact date). Add placeholders for Rath Yatra, Navratri and known stadium matches; fill in the real dates when they are announced.

### Step 7: Write the small modules and `check_apis.py`

**`backend/app/hotspots.py`:**

```python
"""
hotspots.py: loads the list of junctions we monitor from data/hotspots.json.

Why a file and not the database: the list changes rarely and should be reviewed in git.
"""
import json
from functools import lru_cache
from pathlib import Path

HOTSPOTS_FILE = Path(__file__).resolve().parent.parent / "data" / "hotspots.json"


@lru_cache  # read the file once, then remember it
def _all_hotspots() -> tuple[dict, ...]:
    with open(HOTSPOTS_FILE, encoding="utf-8") as file:
        return tuple(json.load(file))


def load_hotspots(active_only: bool = True) -> list[dict]:
    """All hotspots (or only the active ones) as plain dicts."""
    return [h for h in _all_hotspots() if h["active"] or not active_only]


def get_hotspot(hotspot_id: str) -> dict | None:
    """One hotspot by id, or None if it doesn't exist."""
    for hotspot in _all_hotspots():
        if hotspot["id"] == hotspot_id:
            return hotspot
    return None
```

**`backend/app/services/tomtom.py`** (basic version; Phase 2 adds retries):

```python
"""
tomtom.py: our "traffic provider": asks TomTom how fast traffic moves at a point.

Why a separate module: if we ever switch provider, only this file changes.
The rest of the app only uses fetch_flow(lat, lon).
"""
import requests

from app.config import settings

FLOW_URL = "https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json"


class TomTomError(Exception):
    """A TomTom request failed. The message never contains the API key."""


def fetch_flow(lat: float, lon: float) -> dict:
    """Return live speed data for the road segment nearest to (lat, lon)."""
    try:
        response = requests.get(
            FLOW_URL,
            params={"point": f"{lat},{lon}", "unit": "KMPH", "key": settings.tomtom_api_key},
            timeout=10,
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
        "segment_coordinates": data["coordinates"]["coordinate"],  # used only for verification
    }
```

**`backend/app/services/weather.py`:** `fetch_current_weather() -> dict` calls the "current" URL and returns `temperature_c`, `precipitation_mm`, `rain_mm`, `weather_code`, `cloud_cover_pct`, `wind_speed_kmh`, `is_day`. Use the same error style as above (Open-Meteo has no key, but keep the habit).

**`backend/app/services/days.py`:**

```python
"""
days.py: answers "is this date special?": public holidays (holidays library)
and local events from data/special_days.csv (Uttarayan, Navratri, matches...).

Named days.py (not calendar.py) so it isn't confused with Python's built-in calendar module.
"""
import csv
from datetime import date
from functools import lru_cache
from pathlib import Path

import holidays

SPECIAL_DAYS_FILE = Path(__file__).resolve().parents[2] / "data" / "special_days.csv"


@lru_cache
def _public_holidays() -> holidays.HolidayBase:
    return holidays.country_holidays("IN", subdiv="GJ", years=range(2026, 2031))


@lru_cache
def _special_days() -> dict[date, dict]:
    """date -> {"name": ..., "type": ...}. Rows with placeholder dates are skipped."""
    result = {}
    with open(SPECIAL_DAYS_FILE, encoding="utf-8") as file:
        for row in csv.DictReader(file):
            try:
                day = date.fromisoformat(row["date"])
            except ValueError:
                continue  # e.g. "YYYY-MM-DD" placeholder
            result[day] = {"name": row["name"], "type": row["type"]}
    return result


def is_public_holiday(day: date) -> bool:
    return day in _public_holidays()


def special_day_type(day: date) -> str:
    """'festival', 'match', 'procession', 'other', or 'none'."""
    return _special_days().get(day, {}).get("type", "none")


def special_day_name(day: date) -> str | None:
    holiday_name = _public_holidays().get(day)
    return holiday_name or _special_days().get(day, {}).get("name")
```

**`backend/scripts/check_apis.py`** prints something like this (example values):

```
TomTom: 10 hotspots
id                        frc   speed  free  ratio  conf  closed
iskcon-cross-roads        FRC1   34.0  52.0  0.654  0.95  no
paldi-cross-roads         FRC2   18.0  42.0  0.429  0.93  no
...
Weather (Open-Meteo): 27.4 °C, rain 0.0 mm, code 1
Upcoming special days: 2027-01-14 Uttarayan (festival), 2027-01-26 Republic Day (holiday)
TomTom requests used by this run: 10
```

Options: `--hotspot <id>` checks just one; `--geojson` also writes `data_exports/segments.geojson`.

Run it from `backend/`:

```powershell
python -m scripts.check_apis
```

---

## 5. Definition of Done

- [ ] `TOMTOM_API_KEY` works (`check_apis.py` shows speeds).
- [ ] **D-03 "Terms check result" is filled in** with "allowed" or "allowed with limits" (and the limits are noted). ⛔ Otherwise stop here.
- [ ] `COLLECT_INTERVAL_MIN` is chosen from the real quota and written in `.env` + notes.
- [ ] `hotspots.json` has **10 active hotspots**. Each has `verified_on` and `verified_frc` in FRC0–FRC3 and was visually checked on geojson.io.
- [ ] `special_days.csv` exists with at least Uttarayan (real date) and placeholders for the other events.
- [ ] `holidays` Gujarat support checked; differences from the official list noted.
- [ ] `python -m scripts.check_apis` prints 10 rows + weather + upcoming special days, with no errors.
- [ ] The API key appears nowhere in git (`git grep -n "<first 6 chars of key>"` finds nothing).

## 6. How to verify

```powershell
cd backend
python -m scripts.check_apis
python -m scripts.check_apis --hotspot paldi-cross-roads --geojson
# open https://geojson.io and drag in backend/data_exports/segments.geojson
```

Daytime ratios should mostly be 0.4–1.0, and night ratios close to 1.0.

## 7. Common pitfalls

| Problem | Fix |
|---|---|
| HTTP 403 from TomTom | The key doesn't have the Traffic API product enabled, or it was copied wrongly. |
| HTTP 429 | You hit the quota; wait until it resets. Don't loop requests in scripts. |
| Every hotspot shows `confidence` < 0.5 at night | Normal: little live data at night. Check again in daytime. |
| Matched segment is a flyover or service road | Move the point a few metres onto the intended carriageway and re-check. |
| Two hotspots match the **same** segment | Move one of them, or drop it. Duplicates waste quota. |
| `FileNotFoundError` for `hotspots.json` | Run scripts from `backend/` with `python -m scripts.check_apis`. |

## 8. Explain it in 3 sentences

> We chose 10 busy Ahmedabad junctions and checked on a map that TomTom reports the right main road for each one. We confirmed we're allowed to use TomTom's data this way and chose how often to collect it so we stay inside the free quota. A single script, `check_apis.py`, proves that traffic, weather and holiday data all work before we automate anything.
