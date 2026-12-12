# Phase 3: Backend API (live, history, patterns, health)

> **Goal:** Build the REST API the website will use: live status of all junctions, one junction's details, history, typical weekly pattern, and a full health check. Everything reads **only from MongoDB** (never from TomTom). Add consistent errors and tests.

| | |
|---|---|
| **Effort** | 2–3 days |
| **Needs** | Phase 2 (collector running, so there is real data to serve) |
| **Unlocks** | Phase 4 (website) |

---

## 1. Why this phase matters

The website should be a thin display layer. All the logic (freshness, sorting worst-first, IST conversion, averaging patterns) lives in **one tested place**: the backend. Doing it here once means the website stays simple, and the same rules apply everywhere.

## 2. Prerequisites

- Collector has been running for at least a few hours, so there's real data.
- Read [reference/api.md](../reference/api.md) (endpoints marked Phase 3) and [architecture.md §3](../reference/architecture.md#3-folder-layout-target-after-phase-8) (layering rule).

## 3. Deliverables

| File | Description |
|---|---|
| `backend/app/errors.py` | `ApiError` + exception handlers → `{"error": {"code", "message"}}` |
| `backend/app/schemas.py` | Pydantic response models |
| `backend/app/services/traffic_data.py` | `get_latest_reading`, `get_live_overview`, `get_history`, `get_weekly_pattern`, `get_data_status` |
| `backend/app/routers/hotspots.py` | `GET /api/hotspots`, `GET /api/hotspots/{hotspot_id}` |
| `backend/app/routers/traffic.py` | `GET /api/traffic/live`, `/{hotspot_id}/history`, `/{hotspot_id}/pattern` |
| `backend/app/routers/health.py` | Full version with the `data` block |
| `backend/app/main.py` | Registers routers + error handlers, creates indexes at startup |
| `backend/tests/conftest.py` + `test_api_*.py` | mongomock-based tests |

Endpoints are exactly as specified in [api.md](../reference/api.md): `/api/health`, `/api/hotspots`, `/api/hotspots/{hotspot_id}`, `/api/traffic/live`, `/api/traffic/{hotspot_id}/history`, `/api/traffic/{hotspot_id}/pattern`.

---

## 4. Steps

### Step 1: Errors (`errors.py`)

```python
"""
errors.py: one error format for the whole API: {"error": {"code": ..., "message": ...}}.

Why: the website can show any error the same way, and we never leak stack traces.
"""
import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError

logger = logging.getLogger(__name__)


class ApiError(Exception):
    """Raise this from any router or service to return a clean error."""

    def __init__(self, status: int, code: str, message: str):
        self.status, self.code, self.message = status, code, message


def _error_response(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message}}, status_code=status)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    def handle_api_error(request: Request, error: ApiError):
        return _error_response(error.status, error.code, error.message)

    @app.exception_handler(RequestValidationError)
    def handle_validation_error(request: Request, error: RequestValidationError):
        return _error_response(422, "VALIDATION_ERROR", "Some request parameters are invalid.")

    @app.exception_handler(PyMongoError)
    def handle_database_error(request: Request, error: PyMongoError):
        logger.error("Database error on %s: %s", request.url.path, type(error).__name__)
        return _error_response(503, "DB_UNAVAILABLE", "The database is not reachable right now.")

    @app.exception_handler(Exception)
    def handle_unexpected_error(request: Request, error: Exception):
        logger.exception("Unexpected error on %s", request.url.path)
        return _error_response(500, "INTERNAL_ERROR", "Something went wrong on our side.")
```

### Step 2: Response schemas (`schemas.py`)

Write one Pydantic model per response shape in api.md (`Hotspot`, `LatestReading`, `LiveHotspot`, `LiveResponse`, `HistoryPoint`, `HistoryResponse`, `PatternCell`, `PatternResponse`, `HealthResponse`). Use them as `response_model=` on routes. Swagger then shows exact shapes, and FastAPI checks our own output.

```python
class LatestReading(BaseModel):
    slot_time: datetime
    local_time: str              # "HH:MM" in IST
    current_speed_kmph: float
    free_flow_speed_kmph: float
    congestion_ratio: float
    level: Literal["low", "normal", "high", "heavy"]
    delay_min: float
    confidence: float
    road_closure: bool
    is_stale: bool
```

### Step 3: Services (`services/traffic_data.py`)

Small functions, each with one job:

| Function | Does |
|---|---|
| `freshness_limit_min()` | `2 × COLLECT_INTERVAL_MIN + 15` |
| `to_local_hhmm(moment)` | UTC datetime → `"18:00"` IST |
| `reading_to_latest(reading)` | Adds `local_time`, `delay_min`, `is_stale` to a stored reading |
| `get_latest_reading(hotspot_id)` | Newest reading for one hotspot, or `None` |
| `get_live_overview()` | Latest for every active hotspot, sorted worst first, plus city average + latest weather |
| `get_history(hotspot_id, hours)` | Readings from the last N hours, oldest → newest |
| `get_weekly_pattern(hotspot_id, weeks)` | Average ratio by IST day × hour (pandas) |
| `get_data_status()` | Last slot time, minutes since, `is_fresh`, `days_collected`, active hotspots (for health) |

Example (history):

```python
def get_history(hotspot_id: str, hours: int) -> list[dict]:
    """Readings for one hotspot from the last `hours` hours, oldest first."""
    since = datetime.now(timezone.utc) - timedelta(hours=hours)
    cursor = get_db()["readings"].find(
        {"hotspot_id": hotspot_id, "slot_time": {"$gte": since}},
        {"_id": 0, "slot_time": 1, "congestion_ratio": 1, "level": 1,
         "current_speed_kmph": 1, "free_flow_speed_kmph": 1},
    ).sort("slot_time", 1)
    return [{**reading, "local_time": to_local_hhmm(reading["slot_time"])} for reading in cursor]
```

Example (weekly pattern with pandas, easier to read than a Mongo aggregation):

```python
def get_weekly_pattern(hotspot_id: str, weeks: int) -> dict:
    """Average congestion by IST day-of-week and hour over the last `weeks` weeks."""
    since = datetime.now(timezone.utc) - timedelta(weeks=weeks)
    rows = list(get_db()["readings"].find(
        {"hotspot_id": hotspot_id, "slot_time": {"$gte": since}},
        {"_id": 0, "slot_time": 1, "congestion_ratio": 1},
    ))
    if not rows:
        return {"hotspot_id": hotspot_id, "weeks": weeks, "days_covered": 0, "cells": []}

    data = pd.DataFrame(rows)
    local_time = pd.to_datetime(data["slot_time"], utc=True).dt.tz_convert(settings.timezone)
    data["day_of_week"] = local_time.dt.dayofweek
    data["hour"] = local_time.dt.hour

    grouped = (
        data.groupby(["day_of_week", "hour"])["congestion_ratio"]
        .agg(average_ratio="mean", samples="count")
        .reset_index()
    )
    cells = [
        {
            "day_of_week": int(row.day_of_week),
            "hour": int(row.hour),
            "average_ratio": round(float(row.average_ratio), 3),
            "level": ratio_to_level(row.average_ratio),
            "samples": int(row.samples),
        }
        for row in grouped.itertuples()
    ]
    return {"hotspot_id": hotspot_id, "weeks": weeks,
            "days_covered": int(local_time.dt.date.nunique()), "cells": cells}
```

`days_collected` for health = the number of distinct IST dates in `readings`. Compute it with pandas on the `slot_time` values only (fast enough for years of data), or with a Mongo aggregation that groups by `$dateToString` with `timezone: "Asia/Kolkata"`.

### Step 4: Routers

Routers only **check input → call a service → return**. Example:

```python
"""traffic.py: live status, history and weekly patterns for the website."""
from fastapi import APIRouter, Query

from app.errors import ApiError
from app.hotspots import get_hotspot
from app.schemas import HistoryResponse
from app.services import traffic_data

router = APIRouter(prefix="/api/traffic")


def require_hotspot(hotspot_id: str) -> dict:
    """Return the hotspot or stop with a 404 error."""
    hotspot = get_hotspot(hotspot_id)
    if hotspot is None or not hotspot["active"]:
        raise ApiError(404, "HOTSPOT_NOT_FOUND", f"No hotspot with id '{hotspot_id}'.")
    return hotspot


@router.get("/{hotspot_id}/history", response_model=HistoryResponse)
def history(hotspot_id: str, hours: int = Query(24, ge=1, le=168)):
    require_hotspot(hotspot_id)
    return {"hotspot_id": hotspot_id, "hours": hours,
            "points": traffic_data.get_history(hotspot_id, hours)}
```

> Route order matters: define `/live` **before** `/{hotspot_id}/...` routes in `traffic.py`, so "live" isn't treated as a hotspot id.

Put `require_hotspot` in a shared place (e.g. `app/hotspots.py`) so `hotspots.py` and `traffic.py` can both use it.

### Step 5: Full health endpoint

Extend Phase 0's health with the `data` block from [api.md](../reference/api.md#get-apihealth). Rules:

- DB down → 503, `status: "down"`, no `data` block.
- DB up, `is_fresh` false → `status: "degraded"`.
- DB up and fresh → `status: "ok"`. (Phase 6 also adds the `model` block.)

### Step 6: Startup (`main.py`)

Use FastAPI's `lifespan` to call `create_indexes()` once at startup. Wrap it in `try/except` with a warning log, so **the server still starts if MongoDB is temporarily down**. Register error handlers and the new routers.

### Step 7: Tests with mongomock

**`tests/conftest.py`:**

```python
import mongomock
import pytest
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient

from app import db
from app.main import app


@pytest.fixture
def fake_db():
    """A fresh in-memory MongoDB for every test."""
    database = mongomock.MongoClient(tz_aware=True)["test"]
    db.use_test_db(database)
    return database


@pytest.fixture
def client(fake_db, monkeypatch):
    monkeypatch.setattr(db, "ping", lambda: True)
    return TestClient(app)


@pytest.fixture
def seeded_db(fake_db):
    """Two hours of readings for one hotspot, every 30 minutes."""
    now = datetime.now(timezone.utc).replace(second=0, microsecond=0)
    for slots_ago in range(4):
        fake_db["readings"].insert_one({
            "hotspot_id": "paldi-cross-roads",
            "slot_time": now - timedelta(minutes=30 * slots_ago),
            "current_speed_kmph": 20, "free_flow_speed_kmph": 40,
            "current_travel_time_s": 180, "free_flow_travel_time_s": 90,
            "congestion_ratio": 0.5, "level": "high",
            "confidence": 0.9, "road_closure": False, "frc": "FRC2", "source": "tomtom",
        })
    return fake_db
```

Tests to write (at least):

| Test | Checks |
|---|---|
| `test_live_sorted_worst_first` | Order of `hotspots` in `/api/traffic/live` |
| `test_unknown_hotspot_returns_404` | `code == "HOTSPOT_NOT_FOUND"` |
| `test_history_rejects_too_many_hours` | `hours=999` → 422 `VALIDATION_ERROR` |
| `test_history_is_oldest_first` | Sorting |
| `test_pattern_uses_ist_hours` | A reading at 03:30 UTC is counted in hour 9 (09:00 IST) |
| `test_health_degraded_when_stale` | Newest reading 3 h old → `status: "degraded"` |
| `test_delay_minutes` | (180 − 90) / 60 = 1.5 |

> Tests must never call TomTom or Atlas. Use mongomock + monkeypatch only.

---

## 5. Definition of Done

- [ ] All 6 endpoints in the deliverables list return real data locally (with `MONGODB_DB=trafficflow`, read-only).
- [ ] Responses match [api.md](../reference/api.md) field by field (check in Swagger at `/docs`).
- [ ] Errors always have the `{"error": {"code", "message"}}` shape; no stack traces in responses.
- [ ] Server starts and `/api/health` answers 503 (not a crash) when MongoDB is unreachable.
- [ ] No endpoint calls TomTom (search: `tomtom` is only imported by `collector.py` and `check_apis.py`).
- [ ] `pytest` passes with ≥ 7 API tests.
- [ ] `ruff check .` is clean.

## 6. How to verify

```powershell
cd backend
uvicorn app.main:app --reload
curl.exe http://localhost:8000/api/traffic/live
curl.exe "http://localhost:8000/api/traffic/paldi-cross-roads/history?hours=6"
curl.exe "http://localhost:8000/api/traffic/paldi-cross-roads/pattern?weeks=1"
curl.exe http://localhost:8000/api/hotspots/does-not-exist       # → 404 HOTSPOT_NOT_FOUND
pytest -q
```

Sanity check by eye: at 9–10 a.m. or 6–8 p.m. IST on a weekday, some hotspots should be `high`/`heavy`. At 3 a.m., almost everything should be `low`.

## 7. Common pitfalls

| Problem | Fix |
|---|---|
| Pattern shows the rush hour at 03:00–04:00 | You grouped by UTC hour. Convert to IST first (`tz_convert("Asia/Kolkata")`). |
| `TypeError: can't compare offset-naive and offset-aware datetimes` | mongomock/pymongo client not created with `tz_aware=True`, or you used `datetime.utcnow()` (naive). Use `datetime.now(timezone.utc)`. |
| `ObjectId is not JSON serializable` | Exclude `_id` in the projection (`{"_id": 0, ...}`) or use response models. |
| `/api/traffic/live` returns 404 HOTSPOT_NOT_FOUND | The `/{hotspot_id}` route was declared before `/live`. Reorder. |
| Slow responses | Missing index on `{hotspot_id, slot_time}`; make sure `create_indexes()` ran. |

## 8. Explain it in 3 sentences

> The FastAPI backend reads the readings the collector saved and serves them as clean JSON: live status of every junction (worst first), history for the last hours, and an average "typical week" heatmap. All the rules live in small, tested service functions: converting UTC to Indian time, deciding whether data is stale, and averaging patterns. Every error has the same simple format, and no user request ever calls TomTom, so our quota can't be abused.
