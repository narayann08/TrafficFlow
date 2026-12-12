# Data Model (MongoDB)

Database names: **`trafficflow`** (production) and **`trafficflow_dev`** (local development), both in the same Atlas cluster.

| Collection | One document = | Written by | Phase |
|---|---|---|---|
| `readings` | One hotspot at one time slot (TomTom data + our computed level) | Collector | 2 |
| `weather` | City weather at one time slot | Collector | 2 |
| `collection_runs` | One run of the collector (success/failure summary) | Collector | 2 |
| `model_registry` | One trained model version + its "model card" | Training | 5 |
| `models.files` / `models.chunks` | The model file itself (GridFS bucket `models`) | Training | 5 |
| `forecast_snapshots` | One forecast for one hotspot + slot, saved before the slot happens | Daily job | 7 |
| `forecast_scores` | Accuracy of one day's forecasts vs reality | Daily job | 7 |

---

## 1. Rules for all collections

1. **All times are stored in UTC** as real MongoDB dates. Create the client with `MongoClient(..., tz_aware=True)` so Python gets timezone-aware datetimes back.
2. **Convert to IST (`Asia/Kolkata`) only** when building ML features or displaying times. IST = UTC + 5:30.
3. **Slot times are rounded down** to the collection interval (default 30 min). A reading fetched at 04:43:12 UTC gets `slot_time = 04:30:00 UTC` (= 10:00 IST). This makes joins between `readings`, `weather` and `forecast_snapshots` simple equality matches.
4. **Field names are `snake_case` and include units** (`current_speed_kmph`, `rain_mm`, `free_flow_travel_time_s`).
5. **Writes are idempotent.** The collector uses `update_one(..., upsert=True)` on the unique key, so running it twice for the same slot does not create duplicates.
6. Level values are always lowercase strings: `"low"`, `"normal"`, `"high"`, `"heavy"`.

### Slot rounding example

```python
from datetime import datetime, timezone

def round_down_to_slot(moment: datetime, interval_min: int) -> datetime:
    """10:43 with a 30-minute interval becomes 10:30."""
    minute = (moment.minute // interval_min) * interval_min
    return moment.replace(minute=minute, second=0, microsecond=0)
```

---

## 2. Collections

### 2.1 `readings`

```json
{
  "_id": "ObjectId(...)",
  "hotspot_id": "paldi-cross-roads",
  "slot_time": "2027-01-20T12:30:00Z",
  "fetched_at": "2027-01-20T12:31:07Z",
  "current_speed_kmph": 18,
  "free_flow_speed_kmph": 42,
  "current_travel_time_s": 210,
  "free_flow_travel_time_s": 90,
  "confidence": 0.93,
  "road_closure": false,
  "frc": "FRC2",
  "congestion_ratio": 0.429,
  "level": "high",
  "source": "tomtom"
}
```

- `congestion_ratio = current_speed_kmph / free_flow_speed_kmph`, clipped to 0–1, rounded to 3 decimals. See [ml-design.md §2](ml-design.md#2-what-we-predict-the-target).
- `level` comes from `app/levels.py`. If thresholds change later, recompute with a one-off script.
- **Indexes:** unique `{hotspot_id: 1, slot_time: 1}`; `{slot_time: 1}`.

### 2.2 `weather`

```json
{
  "slot_time": "2027-01-20T12:30:00Z",
  "fetched_at": "2027-01-20T12:31:09Z",
  "temperature_c": 27.4,
  "precipitation_mm": 0.0,
  "rain_mm": 0.0,
  "weather_code": 1,
  "cloud_cover_pct": 20,
  "wind_speed_kmh": 9.7,
  "is_day": true,
  "source": "open-meteo"
}
```

- **Indexes:** unique `{slot_time: 1}`.
- `weather_code` uses the WMO codes Open-Meteo returns (0 = clear, 61–65 = rain…).

### 2.3 `collection_runs`

```json
{
  "started_at": "2027-01-20T12:31:02Z",
  "finished_at": "2027-01-20T12:31:14Z",
  "duration_s": 12.1,
  "slot_time": "2027-01-20T12:30:00Z",
  "trigger": "github-actions",
  "hotspots_ok": 9,
  "hotspots_failed": 1,
  "errors": [ { "hotspot_id": "kalupur-station", "error": "TomTom returned HTTP 503" } ],
  "tomtom_requests": 11,
  "weather_ok": true
}
```

- `trigger` is one of `"github-actions"`, `"manual"`, `"admin-endpoint"`.
- `tomtom_requests` counts retries too, so the quota can be tracked.
- **Indexes:** `{started_at: 1}`. In Phase 7 this becomes a **TTL index** (`expireAfterSeconds` = 90 days), so old run logs delete themselves.
- Error messages must **never** contain the API key. See [config-and-security.md](config-and-security.md#4-secrets-never-leak-checklist).

### 2.4 `model_registry`

One document per trained model version. This is the **model card**.

```json
{
  "version": "2027-01-24-gradient_boosting",
  "model_name": "gradient_boosting",
  "created_at": "2027-01-24T21:35:00Z",
  "is_champion": true,
  "gridfs_id": "ObjectId(...)",
  "file_size_mb": 1.8,
  "training_data": {
    "from": "2026-12-28", "to": "2027-01-23",
    "train_days": 21, "test_days": 6,
    "rows": 12960, "hotspots": 10
  },
  "features": ["hotspot_id", "hour", "minute_of_day", "time_sin", "time_cos", "day_of_week",
               "is_weekend", "is_holiday", "special_day_type", "rain_mm", "temperature_c", "is_raining"],
  "level_thresholds": { "low": 0.80, "normal": 0.60, "high": 0.40 },
  "comparison": [
    { "name": "baseline",          "mae_ratio": 0.092, "mae_speed_kmph": 3.6, "level_accuracy": 0.68, "macro_f1": 0.55, "vs_baseline_pct": 0.0 },
    { "name": "knn",               "mae_ratio": 0.088, "mae_speed_kmph": 3.4, "level_accuracy": 0.69, "macro_f1": 0.56, "vs_baseline_pct": 4.3 },
    { "name": "random_forest",     "mae_ratio": 0.079, "mae_speed_kmph": 3.1, "level_accuracy": 0.73, "macro_f1": 0.61, "vs_baseline_pct": 14.1 },
    { "name": "gradient_boosting", "mae_ratio": 0.076, "mae_speed_kmph": 2.9, "level_accuracy": 0.74, "macro_f1": 0.63, "vs_baseline_pct": 17.4 }
  ],
  "best_params": { "model__learning_rate": 0.05, "model__max_iter": 400, "model__max_leaf_nodes": 31 },
  "feature_importance": [ { "feature": "minute_of_day", "importance": 0.041 }, { "feature": "hotspot_id", "importance": 0.033 } ],
  "library_versions": { "scikit-learn": "1.x.y", "pandas": "2.x.y" },
  "notes": "Weekly retrain"
}
```

> The numbers above are **made up to show the format**. Real numbers come from Phase 5.

- Exactly **one** document has `is_champion: true` at a time.
- If no ML model beats the baseline by ≥5%, the baseline itself is saved and marked champion (`model_name: "baseline"`).
- Phase 7 clean-up deletes old model **files** but keeps their cards: `gridfs_id` becomes `null`. Such a version can't be made champion again.
- **Indexes:** unique `{version: 1}`; `{is_champion: 1, created_at: -1}`.

### 2.5 GridFS bucket `models`

Stores the `joblib`-serialised sklearn Pipeline (or `BaselineModel`). GridFS splits big files into chunks, so the model is safe even if Render's disk is wiped on redeploy. Access only via `app/ml/model_store.py`:

```python
save_model(model, card) -> str       # returns version
load_champion() -> (model, card)     # (None, None) if nothing trained yet
set_champion(version) -> None
```

### 2.6 `forecast_snapshots` (Phase 7)

Each night the daily job saves the forecast for **today** for every hotspot (48 slots each), together with the baseline's guess. The next night these are compared with real readings.

```json
{
  "made_on": "2027-01-21",
  "made_at": "2027-01-20T18:46:00Z",
  "hotspot_id": "paldi-cross-roads",
  "slot_time": "2027-01-21T03:30:00Z",
  "model_version": "2027-01-17-gradient_boosting",
  "method": "model",
  "predicted_ratio": 0.62,
  "predicted_level": "normal",
  "baseline_ratio": 0.58,
  "baseline_level": "high"
}
```

- `made_on` = the IST date the forecast is *for* (string `YYYY-MM-DD`).
- **Indexes:** unique `{hotspot_id: 1, slot_time: 1, made_on: 1}`; `{made_on: 1}`.

### 2.7 `forecast_scores` (Phase 7)

```json
{
  "date": "2027-01-21",
  "scored_at": "2027-01-21T18:46:30Z",
  "model_version": "2027-01-17-gradient_boosting",
  "n_slots": 472,
  "mae_ratio": 0.081,
  "level_accuracy": 0.72,
  "baseline_mae_ratio": 0.095,
  "baseline_level_accuracy": 0.66,
  "per_hotspot": [ { "hotspot_id": "paldi-cross-roads", "mae_ratio": 0.07, "level_accuracy": 0.77, "n_slots": 47 } ]
}
```

- `n_slots` counts only slots that have **both** a snapshot and a real reading.
- **Indexes:** unique `{date: 1}`.

---

## 3. Hotspots config file (not a collection)

Hotspots change rarely and should be reviewed in pull requests, so they live in **`backend/data/hotspots.json`** in git rather than in the database.

```json
[
  {
    "id": "paldi-cross-roads",
    "name": "Paldi Cross Roads",
    "area": "Paldi",
    "road": "Main road towards Ashram Road (northbound)",
    "lat": 23.0130,
    "lon": 72.5630,
    "active": true,
    "verified_on": "2026-12-20",
    "verified_frc": "FRC2"
  }
]
```

- `id` is lowercase kebab-case, unique, and **never changes** once data is collected (readings point to it).
- To stop collecting a hotspot, set `"active": false`. Don't delete it, because old readings still reference it.

---

## 4. Storage estimate

| Collection | Docs / year (10 hotspots, 30 min) | Approx. size |
|---|---|---|
| `readings` | 10 × 48 × 365 ≈ 175,000 | ~45 MB incl. indexes |
| `weather` | 48 × 365 ≈ 17,500 | ~4 MB |
| `collection_runs` | 17,500 | ~5 MB |
| `forecast_snapshots` | 10 × 48 × 365 ≈ 175,000 | ~40 MB |
| models (GridFS) | ~52 versions × 2–30 MB | keep last 8 versions → < 150 MB |

That is about 250 MB per year, which fits the 512 MB free cluster. Phase 7 adds a cleanup step that keeps only the last 8 model versions and deletes `collection_runs` older than 90 days (TTL index).
