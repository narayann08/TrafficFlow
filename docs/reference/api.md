# API Reference

- **Base URL:** `http://localhost:8000` locally, or the Render URL in production.
- **Format:** all responses are JSON.
- **Interactive docs:** FastAPI generates Swagger UI at **`/docs`** automatically. Use it to try every endpoint.

| Method | Path | Purpose | Phase |
|---|---|---|---|
| GET | `/api/health` | Is everything working? How fresh is the data? | 0 (basic), 3 (full) |
| GET | `/api/hotspots` | List of monitored junctions | 3 |
| GET | `/api/hotspots/{hotspot_id}` | One junction + its latest reading | 3 |
| GET | `/api/traffic/live` | Latest status of every junction + city summary | 3 |
| GET | `/api/traffic/{hotspot_id}/history` | Readings for the last N hours | 3 |
| GET | `/api/traffic/{hotspot_id}/pattern` | Typical week: average by day × hour | 3 |
| GET | `/api/forecast/{hotspot_id}` | 48-slot forecast for one day | 6 |
| GET | `/api/forecast/best-time` | Best slots to pass one or more junctions | 6 |
| GET | `/api/model` | Champion model card + 4-model comparison | 6 |
| GET | `/api/model/accuracy` | Daily tracked accuracy vs reality | 7 |
| POST | `/api/admin/reload-model` | Reload champion from DB (protected) | 6 |
| POST | `/api/admin/collect` | Run one collection (fallback scheduler, protected) | 2 |

**Time format:**
- Timestamps are ISO-8601 in **UTC** with `Z` (e.g. `"2027-01-20T12:30:00Z"`).
- For convenience, responses also include `local_time` (`"HH:MM"`, IST) where useful.
- `date` parameters are **IST calendar dates** (`YYYY-MM-DD`).

---

## Errors

Every error uses the same shape:

```json
{ "error": { "code": "HOTSPOT_NOT_FOUND", "message": "No hotspot with id 'paldi-x'." } }
```

| HTTP | `code` | When |
|---|---|---|
| 400 | `INVALID_DATE` | `date` is not `YYYY-MM-DD` |
| 400 | `DATE_OUT_OF_RANGE` | Forecast date not within today … today + 6 (IST) |
| 400 | `INVALID_PARAMETER` | Parameters that are each valid but don't make sense together, or fail our own checks (e.g. `from` later than `to`, more than 3 hotspots, unknown hotspot inside `hotspots=`) |
| 401 | `UNAUTHORIZED` | Admin endpoint without a correct `X-Admin-Token` header |
| 404 | `HOTSPOT_NOT_FOUND` | Unknown `hotspot_id` |
| 409 | `NOT_ENOUGH_DATA` | Forecast asked for but fewer than 3 days of data exist |
| 422 | `VALIDATION_ERROR` | FastAPI's automatic checks failed: wrong type or number out of range (e.g. `hours=999`, `weeks=abc`) |
| 500 | `INTERNAL_ERROR` | Unexpected bug (details only in server logs, never in the response) |
| 503 | `DB_UNAVAILABLE` | MongoDB cannot be reached |

---

## GET `/api/health`

Used by the website's status badge, the keep-alive pinger, and Render's health check.

```json
{
  "status": "ok",
  "time": "2027-01-20T12:41:00Z",
  "db": "connected",
  "data": {
    "last_slot_time": "2027-01-20T12:30:00Z",
    "minutes_since_last_reading": 11,
    "is_fresh": true,
    "days_collected": 23,
    "min_training_days": 14,
    "active_hotspots": 10
  },
  "model": {
    "loaded": true,
    "method": "model",
    "name": "gradient_boosting",
    "version": "2027-01-17-gradient_boosting"
  }
}
```

| Field | Rule |
|---|---|
| `status` | `"ok"`: DB connected **and** data fresh. `"degraded"`: DB connected but data stale or no model. `"down"`: DB unreachable (HTTP 503). |
| `is_fresh` | `minutes_since_last_reading ≤ 2 × COLLECT_INTERVAL_MIN + 15` (75 min by default; allows for GitHub Actions delays) |
| `days_collected` | Number of distinct IST dates that have readings |
| `model.method` | `"model"` (ML champion), `"baseline"` (baseline is champion or no model yet but ≥3 days of data), `"none"` (< 3 days of data) |

Phase 0 version (before data exists): `{"status": "ok", "time": "...", "db": "connected"}`.

---

## GET `/api/hotspots`

```json
{
  "hotspots": [
    { "id": "paldi-cross-roads", "name": "Paldi Cross Roads", "area": "Paldi",
      "road": "Main road towards Ashram Road (northbound)", "lat": 23.013, "lon": 72.563 }
  ]
}
```

Only `active: true` hotspots are returned.

## GET `/api/hotspots/{hotspot_id}`

```json
{
  "hotspot": { "id": "paldi-cross-roads", "name": "Paldi Cross Roads", "area": "Paldi",
               "road": "Main road towards Ashram Road (northbound)", "lat": 23.013, "lon": 72.563 },
  "latest": {
    "slot_time": "2027-01-20T12:30:00Z", "local_time": "18:00",
    "current_speed_kmph": 18, "free_flow_speed_kmph": 42,
    "congestion_ratio": 0.429, "level": "high",
    "delay_min": 2.0, "confidence": 0.93, "road_closure": false, "is_stale": false
  }
}
```

- `delay_min = (current_travel_time_s − free_flow_travel_time_s) / 60`, rounded to 1 decimal. This is the extra time **on this road segment**, not on a whole trip.
- `is_stale = true` when the reading is older than the freshness limit above.
- `latest` is `null` if the hotspot has no readings yet.

---

## GET `/api/traffic/live`

```json
{
  "updated_at": "2027-01-20T12:30:00Z",
  "city": { "name": "Ahmedabad", "average_ratio": 0.71, "level": "normal", "hotspots_reporting": 10 },
  "weather": { "temperature_c": 27.4, "rain_mm": 0.0, "weather_code": 1 },
  "hotspots": [
    { "id": "paldi-cross-roads", "name": "Paldi Cross Roads", "area": "Paldi", "lat": 23.013, "lon": 72.563,
      "slot_time": "2027-01-20T12:30:00Z", "local_time": "18:00",
      "current_speed_kmph": 18, "free_flow_speed_kmph": 42, "congestion_ratio": 0.429,
      "level": "high", "delay_min": 2.0, "confidence": 0.93, "road_closure": false, "is_stale": false }
  ]
}
```

- `hotspots` is sorted **worst first** (lowest `congestion_ratio`).
- `city.average_ratio` = mean of the non-stale hotspots' ratios; `city.level` = its level.

## GET `/api/traffic/{hotspot_id}/history?hours=24`

| Param | Default | Allowed |
|---|---|---|
| `hours` | 24 | 1–168 (7 days) |

```json
{
  "hotspot_id": "paldi-cross-roads",
  "hours": 24,
  "points": [
    { "slot_time": "2027-01-19T12:30:00Z", "local_time": "18:00",
      "congestion_ratio": 0.45, "level": "high", "current_speed_kmph": 19, "free_flow_speed_kmph": 42 }
  ]
}
```

Points are sorted oldest → newest. Missing slots are simply absent; the chart draws a gap.

## GET `/api/traffic/{hotspot_id}/pattern?weeks=4`

"What does a normal week look like here?" Average congestion by **IST** day-of-week × hour over the last N weeks.

| Param | Default | Allowed |
|---|---|---|
| `weeks` | 4 | 1–12 |

```json
{
  "hotspot_id": "paldi-cross-roads",
  "weeks": 4,
  "days_covered": 23,
  "cells": [
    { "day_of_week": 0, "hour": 9, "average_ratio": 0.52, "level": "high", "samples": 8 }
  ]
}
```

- `day_of_week`: 0 = Monday … 6 = Sunday.
- Cells with no data are omitted.
- `samples` = number of readings averaged. The UI fades cells with fewer than 3.

---

## GET `/api/forecast/{hotspot_id}?date=2027-01-21` (Phase 6)

| Param | Default | Allowed |
|---|---|---|
| `date` | today (IST) | today … today + 6 (limited by the 7-day weather forecast) |

```json
{
  "hotspot_id": "paldi-cross-roads",
  "date": "2027-01-21",
  "method": "model",
  "model_version": "2027-01-17-gradient_boosting",
  "generated_at": "2027-01-20T12:41:00Z",
  "slots": [
    { "slot_time": "2027-01-20T18:30:00Z", "local_time": "00:00",
      "predicted_ratio": 0.93, "level": "low", "predicted_speed_kmph": 39.1 }
  ],
  "hints": [
    "Rain expected 17:00–19:00 — roads usually slow down in rain.",
    "Weekday evening peak at this junction is usually 18:00–20:00."
  ]
}
```

- 48 slots (every 30 min, IST midnight to 23:30) when `COLLECT_INTERVAL_MIN=30`.
- `predicted_speed_kmph = predicted_ratio × median free-flow speed of this hotspot` (last 14 days).
- `method`: `"model"` or `"baseline"`. The UI shows which was used.
- `hints` are simple context rules, not model internals. See [ml-design.md §10](ml-design.md#10-explaining-predictions).
- Errors: `409 NOT_ENOUGH_DATA` if fewer than 3 days of data exist.

## GET `/api/forecast/best-time` (Phase 6)

`/api/forecast/best-time?hotspots=iskcon-cross-roads,paldi-cross-roads&date=2027-01-21&from=08:00&to=11:00`

| Param | Required | Rules |
|---|---|---|
| `hotspots` | yes | 1–3 comma-separated ids (the junctions on your route) |
| `date` | no (today) | same as forecast |
| `from`, `to` | no (`06:00`, `22:00`) | IST `HH:MM`, on 30-min boundaries, `from < to` |

```json
{
  "date": "2027-01-21",
  "hotspots": ["iskcon-cross-roads", "paldi-cross-roads"],
  "method": "model",
  "options": [
    { "local_time": "08:00", "average_ratio": 0.84, "level": "low" },
    { "local_time": "08:30", "average_ratio": 0.78, "level": "normal" }
  ],
  "best": { "local_time": "08:00", "average_ratio": 0.84, "level": "low" },
  "worst": { "local_time": "10:00", "average_ratio": 0.51, "level": "high" }
}
```

`options` is sorted **best first** (highest average ratio = freest roads). The UI also re-sorts by time for the chart.

---

## GET `/api/model` (Phase 6)

```json
{
  "status": "ready",
  "champion": {
    "version": "2027-01-17-gradient_boosting",
    "name": "gradient_boosting",
    "created_at": "2027-01-17T21:35:00Z",
    "training_data": { "from": "2026-12-28", "to": "2027-01-16", "train_days": 15, "test_days": 4, "rows": 9120, "hotspots": 10 }
  },
  "comparison": [
    { "name": "baseline", "mae_ratio": 0.092, "mae_speed_kmph": 3.6, "level_accuracy": 0.68, "macro_f1": 0.55, "vs_baseline_pct": 0.0 }
  ],
  "feature_importance": [ { "feature": "minute_of_day", "importance": 0.041 } ],
  "level_thresholds": { "low": 0.80, "normal": 0.60, "high": 0.40 }
}
```

Before any model exists:

```json
{ "status": "collecting_data", "champion": null, "days_collected": 9, "min_training_days": 14 }
```

## GET `/api/model/accuracy?days=30` (Phase 7)

```json
{
  "days": [
    { "date": "2027-01-21", "model_version": "2027-01-17-gradient_boosting", "n_slots": 472,
      "mae_ratio": 0.081, "level_accuracy": 0.72,
      "baseline_mae_ratio": 0.095, "baseline_level_accuracy": 0.66 }
  ],
  "summary": { "days_scored": 14, "avg_level_accuracy": 0.73, "avg_baseline_level_accuracy": 0.66 }
}
```

---

## Admin endpoints (protected)

Both need the header `X-Admin-Token: <ADMIN_TOKEN>`. A wrong or missing token returns `401 UNAUTHORIZED`. Use a long random token (see [config-and-security.md](config-and-security.md)).

### POST `/api/admin/reload-model`
Called by the weekly training workflow after a new champion is saved.

```json
{ "reloaded": true, "version": "2027-01-24-gradient_boosting", "method": "model" }
```

### POST `/api/admin/collect`
Runs one collection immediately. This is the **fallback scheduler**: if GitHub Actions can't run the cron (e.g. private repo), cron-job.org calls this endpoint every 30 min. Returns the `collection_runs` summary (see [data-model.md §2.3](data-model.md#23-collection_runs)).

---

## CORS

Allowed origins come from `CORS_ORIGINS` (comma-separated), e.g. `http://localhost:3000,https://trafficflow.vercel.app`. Allowed methods: `GET`, `POST`.
