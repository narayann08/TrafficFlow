# Phase 2: Automated Data Collector

> **Goal:** Every 30 minutes, automatically ask TomTom about every hotspot and Open-Meteo about the weather. Save the results to MongoDB without duplicates, log each run, and get emailed if it breaks. **Start this as early as possible.** Every day it runs is one more day of training data.

| | |
|---|---|
| **Effort** | ~2 days |
| **Needs** | Phase 1 (including a passed terms check ⛔) |
| **Unlocks** | Phase 3 (API has data to serve) and, after ≥14 days of data, Phase 5 (ML) |

---

## 1. Why this phase matters

The ML models can only be as good as the history we collect. If the collector has gaps, duplicates or wrong timestamps, every later phase suffers. This phase builds a **small, boring, very reliable** pipeline:

```
GitHub Actions (cron */30) → collect_once.py → collector.run_collection()
      → tomtom.fetch_flow() × 10  → readings
      → weather.fetch_current_weather() → weather
      → summary → collection_runs
```

## 2. Prerequisites

- Phase 1 Definition of Done met, **including D-03 = allowed**.
- Code pushed to GitHub (public repo recommended, D-11).

## 3. Deliverables

| File | Description |
|---|---|
| `backend/app/levels.py` | `congestion_ratio()`, `ratio_to_level()` |
| `backend/app/services/tomtom.py` | + retries for timeouts, 429 and 5xx |
| `backend/app/services/collector.py` | `round_down_to_slot()`, `make_reading()`, `run_collection()` |
| `backend/app/db.py` | + `create_indexes()` |
| `backend/scripts/collect_once.py` | Entry point for GitHub Actions / manual runs |
| `backend/scripts/data_report.py` | Data quality report (fill rate per hotspot per day) |
| `backend/app/routers/admin.py` | `POST /api/admin/collect` (fallback scheduler) |
| `.github/workflows/collect.yml` | Runs every 30 min |
| `backend/tests/test_levels.py`, `test_collector.py`, `tests/fixtures/tomtom_flow_sample.json` | Tests |

---

## 4. Steps

### Step 1: `levels.py`

Copy `congestion_ratio()` and `ratio_to_level()` from [code-style-guide.md §4](../reference/code-style-guide.md#4-good-vs-bad-python). Thresholds: [ml-design.md §2](../reference/ml-design.md#2-what-we-predict-the-target). Add tests:

```python
def test_levels_follow_thresholds():
    assert ratio_to_level(0.95) == "low"
    assert ratio_to_level(0.80) == "low"       # boundary belongs to the better level
    assert ratio_to_level(0.79) == "normal"
    assert ratio_to_level(0.45) == "high"
    assert ratio_to_level(0.10) == "heavy"
    assert ratio_to_level(0.95, road_closure=True) == "heavy"


def test_ratio_is_clipped_to_one():
    assert congestion_ratio(60, 50) == 1.0     # faster than "free flow" still counts as 1.0
```

### Step 2: Retries in `tomtom.py`

Wrap the request from Phase 1 in a small retry loop. Retry **only** problems that may go away by themselves:

| Situation | Retry? |
|---|---|
| Timeout / connection error | Yes |
| HTTP 429 (too many requests) | Yes, after a pause |
| HTTP 500–599 | Yes |
| HTTP 400, 403, 404 | **No.** Retrying won't help (bad point or bad key) |

```python
RETRY_WAITS_S = [2, 5]   # wait 2 s, then 5 s → at most 3 attempts


def fetch_flow(lat: float, lon: float) -> dict:
    """Live speed data for the road at (lat, lon), with up to 3 attempts."""
    last_error = None
    for attempt, wait_s in enumerate([0, *RETRY_WAITS_S], start=1):
        time.sleep(wait_s)
        try:
            return _fetch_flow_once(lat, lon)          # the Phase 1 code, renamed
        except TomTomRetryableError as error:
            last_error = error
            logger.warning("TomTom attempt %d failed: %s", attempt, error)
    raise TomTomError(f"TomTom failed after 3 attempts: {last_error}")
```

`_fetch_flow_once` raises `TomTomRetryableError` (a subclass of `TomTomError`) for timeouts, 429 and 5xx, and a plain `TomTomError` otherwise. Count every attempt so `collection_runs.tomtom_requests` is honest about quota use.

Remove `segment_coordinates` from what the collector stores. It is only needed by `check_apis.py`.

### Step 3: `collector.py`

```python
"""
collector.py: runs ONE data collection: asks TomTom about every active hotspot,
asks Open-Meteo about the weather, and saves everything to MongoDB.

Who calls this:  scripts/collect_once.py (GitHub Actions, every 30 min)
                 routers/admin.py (POST /api/admin/collect, fallback)
Why it exists:   the ML models need a long, clean history of real readings.
"""
import logging
from datetime import datetime, timezone

from app.config import settings
from app.db import get_db
from app.hotspots import load_hotspots
from app.levels import congestion_ratio, ratio_to_level
from app.services import tomtom, weather

logger = logging.getLogger(__name__)


def round_down_to_slot(moment: datetime, interval_min: int) -> datetime:
    """Round a time down to the start of its slot. Example: 10:43 (30-min slots) -> 10:30."""
    minute = (moment.minute // interval_min) * interval_min
    return moment.replace(minute=minute, second=0, microsecond=0)


def make_reading(hotspot_id: str, slot_time: datetime, flow: dict) -> dict:
    """Combine TomTom's answer with our computed ratio and level into one document."""
    ratio = congestion_ratio(flow["current_speed_kmph"], flow["free_flow_speed_kmph"])
    return {
        "hotspot_id": hotspot_id,
        "slot_time": slot_time,
        "fetched_at": datetime.now(timezone.utc),
        "current_speed_kmph": flow["current_speed_kmph"],
        "free_flow_speed_kmph": flow["free_flow_speed_kmph"],
        "current_travel_time_s": flow["current_travel_time_s"],
        "free_flow_travel_time_s": flow["free_flow_travel_time_s"],
        "confidence": flow["confidence"],
        "road_closure": flow["road_closure"],
        "frc": flow["frc"],
        "congestion_ratio": ratio,
        "level": ratio_to_level(ratio, flow["road_closure"]),
        "source": "tomtom",
    }


def run_collection(trigger: str) -> dict:
    """Collect every active hotspot + weather for the current slot. Returns a run summary."""
    started_at = datetime.now(timezone.utc)
    slot_time = round_down_to_slot(started_at, settings.collect_interval_min)
    database = get_db()
    tomtom.reset_request_count()   # count only this run's requests (retries included)

    hotspots = load_hotspots(active_only=True)
    errors = []
    for hotspot in hotspots:
        try:
            flow = tomtom.fetch_flow(hotspot["lat"], hotspot["lon"])
            reading = make_reading(hotspot["id"], slot_time, flow)
            # Upsert = insert, or overwrite if this hotspot+slot already exists (no duplicates).
            database["readings"].update_one(
                {"hotspot_id": hotspot["id"], "slot_time": slot_time}, {"$set": reading}, upsert=True
            )
        except Exception as error:  # one bad hotspot must not stop the others
            errors.append({"hotspot_id": hotspot["id"], "error": str(error)})
            logger.warning("Hotspot %s failed: %s", hotspot["id"], error)

    weather_ok = save_weather(slot_time)   # same pattern: try, upsert on slot_time, return True/False

    summary = {
        "started_at": started_at,
        "finished_at": datetime.now(timezone.utc),
        "slot_time": slot_time,
        "trigger": trigger,
        "hotspots_ok": len(hotspots) - len(errors),
        "hotspots_failed": len(errors),
        "errors": errors,
        "tomtom_requests": tomtom.request_count(),   # counter kept inside tomtom.py
        "weather_ok": weather_ok,
    }
    summary["duration_s"] = round((summary["finished_at"] - started_at).total_seconds(), 1)
    database["collection_runs"].insert_one(dict(summary))  # a copy: insert_one adds an _id we don't return
    return summary
```

> Keep each function short. `save_weather()` follows the same try/upsert pattern on the `weather` collection with `slot_time` as the key.

### Step 4: Indexes in `db.py`

```python
def create_indexes() -> None:
    """Create indexes once (safe to call many times: MongoDB ignores existing ones)."""
    database = get_db()
    database["readings"].create_index([("hotspot_id", 1), ("slot_time", 1)], unique=True)
    database["readings"].create_index("slot_time")
    database["weather"].create_index("slot_time", unique=True)
    database["collection_runs"].create_index("started_at")
```

Call it at the start of `collect_once.py` (and later at API startup).

### Step 5: `scripts/collect_once.py`

- Parses `--trigger` (default `manual`).
- Sets up logging, calls `create_indexes()` then `run_collection(trigger)`.
- Prints a one-line summary: `Slot 2027-01-20T12:30Z: 10/10 hotspots, weather ok, 10 TomTom requests, 6.2 s`.
- **Exit code:** `1` if **every** hotspot failed or MongoDB is unreachable, so GitHub marks the run red and emails you. Otherwise `0`, even with some failures (they're logged in `collection_runs`).

Test locally against `trafficflow_dev`:

```powershell
cd backend
python -m scripts.collect_once
python -m scripts.collect_once      # run twice in the same slot
```

In Atlas → Browse Collections, `readings` should have **10** documents (not 20). The upsert works.

### Step 6: GitHub Actions workflow

**Atlas first:** Network Access → **Add IP Address → Allow access from anywhere (`0.0.0.0/0`)**. GitHub's runners use changing IPs; see the trade-off in [config-and-security.md §5](../reference/config-and-security.md#5-mongodb-atlas-security).

**GitHub secrets** (Settings → Secrets and variables → Actions):

| Secret | Value |
|---|---|
| `MONGODB_URI` | Your Atlas URI |
| `MONGODB_DB` | `trafficflow` ← **production DB**, not `_dev` |
| `TOMTOM_API_KEY` | Your key |

**`.github/workflows/collect.yml`:**

```yaml
name: Collect traffic data

on:
  schedule:
    - cron: "*/30 * * * *"     # every 30 minutes (times are UTC; that's fine for a fixed interval)
  workflow_dispatch: {}         # adds a "Run workflow" button in the Actions tab

concurrency:
  group: collect               # never run two collections at the same time
  cancel-in-progress: false

jobs:
  collect:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    defaults:
      run:
        working-directory: backend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
          cache: pip
          cache-dependency-path: backend/requirements.txt
      - run: pip install -r requirements.txt
      - run: python -m scripts.collect_once --trigger github-actions
        env:
          MONGODB_URI: ${{ secrets.MONGODB_URI }}
          MONGODB_DB: ${{ secrets.MONGODB_DB }}
          TOMTOM_API_KEY: ${{ secrets.TOMTOM_API_KEY }}
          COLLECT_INTERVAL_MIN: "30"
```

> Use the newest major versions of `actions/checkout` and `actions/setup-python` available when you build this.
> If you chose 15-minute collection in Phase 1, use `*/15` and `COLLECT_INTERVAL_MIN: "15"`.

Push, then press **Run workflow** once by hand to test. After that it runs by itself.

**About GitHub delays:** scheduled runs often start a few minutes late, and occasionally a run is skipped. That's why we store `slot_time` (rounded) and `fetched_at` (actual), and why the target is ≥95%, not 100%.

### Step 7: Fallback scheduler (only if GitHub schedules don't run)

If your repo must be private and scheduled runs don't fire:

1. Add `backend/app/routers/admin.py` with `POST /api/admin/collect` (header `X-Admin-Token`; see [api.md](../reference/api.md#admin-endpoints-protected)). It calls `run_collection("admin-endpoint")`.
2. After deploying the backend (Phase 8, or earlier just for this), create a cron-job.org job: every 30 min, method POST, header `X-Admin-Token: <ADMIN_TOKEN>`.

Even if you don't need it, adding the endpoint now is cheap and useful for testing.

### Step 8: Data quality report

`scripts/data_report.py --days 7` prints (example):

```
Data report, last 7 days (slots of 30 min, expected 48/day per hotspot)
hotspot                    filled   pct    low_conf(<0.5)  low  normal  high  heavy
iskcon-cross-roads         332/336  98.8%  6.0%            61%  24%     12%   3%
paldi-cross-roads          329/336  97.9%  7.3%            48%  27%     19%   6%
...
weather                    334/336  99.4%
collection runs: 336 (3 with failures, 0 fully failed)
days with data: 7          TomTom requests: 3,371 (≈ 482/day)
```

Use pandas: load `readings` for the period → group by hotspot → count vs expected. Check it **daily for the first few days**, then weekly. Phase 7 adds a `--fail-if-stale` option for monitoring.

---

## 5. Definition of Done

- [ ] `pytest` passes, including the levels and collector tests. The TomTom parser is tested with a saved sample JSON in `tests/fixtures/`, never with live calls.
- [ ] Running `collect_once` twice in one slot gives no duplicates.
- [ ] `collect.yml` runs automatically. The Actions tab shows green runs every ~30 min.
- [ ] **≥ 95% of slots filled over 48 hours** for every active hotspot (`data_report.py --days 2`).
- [ ] `collection_runs` records each run with counts and errors.
- [ ] Workflow logs and `collection_runs.errors` contain **no API key** and no full TomTom URL.
- [ ] TomTom usage on the dashboard matches the budget (~480/day for 10 hotspots at 30 min).

## 6. How to verify

```powershell
cd backend
pytest -q
python -m scripts.collect_once           # local run against trafficflow_dev
python -m scripts.data_report --days 2   # point MONGODB_DB=trafficflow to check production data
```

On GitHub: **Actions → Collect traffic data**. Open a run and read the log line with the summary.

## 7. Common pitfalls

| Problem | Fix |
|---|---|
| Workflow never starts on schedule | Schedules only run on the **default branch** (`main`). Merge the workflow there. Private repo? See Step 7. |
| `ServerSelectionTimeoutError` in Actions | Atlas Network Access doesn't allow `0.0.0.0/0`, or the `MONGODB_URI` secret is wrong. |
| Readings saved in `trafficflow_dev` instead of production | `MONGODB_DB` secret missing → falls back to the default. Set it to `trafficflow`. |
| Slots at :00/:30 sometimes missing | GitHub skipped or delayed a run by more than 30 min. Acceptable if ≥95% overall; check the report. |
| `free_flow_speed_kmph` is 0 → `ValueError` | `congestion_ratio` rejects it on purpose; the hotspot is logged as failed for that run. If it happens often, re-check that hotspot's point. |
| Datetimes compare wrongly ("can't compare offset-naive and offset-aware") | Make sure `MongoClient(..., tz_aware=True)` and always use `datetime.now(timezone.utc)`. |
| Schedules stop after ~2 months | GitHub disables schedules in public repos after 60 days with no activity. Push a commit or re-enable the workflow ([runbook](../guides/runbook.md#github-schedules-stopped)). |

## 8. Explain it in 3 sentences

> Every 30 minutes a GitHub Actions job runs a small Python script that asks TomTom how fast traffic is moving at each of our 10 junctions and asks Open-Meteo for the weather. Each answer is rounded to its time slot, turned into a congestion ratio and level, and saved with an "upsert", so reruns never create duplicates. Every run is logged, and if every junction fails, GitHub marks the run red and emails us.
