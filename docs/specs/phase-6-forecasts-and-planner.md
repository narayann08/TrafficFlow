# Phase 6: Forecasts, Trip Planner and Model Page

> **Goal:** Serve the champion model through the API: a day forecast per junction, a "best time to travel" planner, and a model page with honest numbers. Then show all of it on the website.

| | |
|---|---|
| **Effort** | 3–4 days |
| **Needs** | Phase 4 (website) + Phase 5 (a saved champion) |
| **Unlocks** | Phase 7 |

---

## 1. Why this phase matters

This is where the project becomes **useful for planning**, not just for watching. A commuter can see "Paldi will be HIGH from 18:00 to 20:00 tomorrow, with rain expected", or "leave at 08:00, not 09:30". The model page shows *why* they can trust it, and how much.

## 2. Prerequisites

- `load_champion()` returns a model (Phase 5).
- Website pages from Phase 4.
- Read [api.md](../reference/api.md) (forecast, best-time, model, admin reload) and [ml-design.md §10](../reference/ml-design.md#10-explaining-predictions) (hints).

## 3. Deliverables

| File | Description |
|---|---|
| `backend/app/services/weather.py` | + `get_hourly_forecast()` with a 60-minute in-memory cache |
| `backend/app/services/predictor.py` | Holds the loaded champion; `forecast_day()`, `best_time()`, `make_hints()`, `reload()` |
| `backend/app/routers/forecast.py` | `GET /api/forecast/best-time`, `GET /api/forecast/{hotspot_id}` |
| `backend/app/routers/model.py` | `GET /api/model` |
| `backend/app/routers/admin.py` | + `POST /api/admin/reload-model` |
| `backend/app/routers/health.py` | + `model` block |
| `backend/app/main.py` | Loads the champion at startup (lifespan) |
| `frontend/components/charts/forecast-chart.tsx` | Actual-so-far + forecast line, level bands |
| `frontend/app/plan/page.tsx` | Trip planner |
| `frontend/app/model/page.tsx` | "How it works" + comparison + importance |
| Tests | `test_predictor.py`, `test_api_forecast.py`, `test_api_model.py` |

---

## 4. Steps

### Step 1: Weather forecast with a cache

```python
_forecast_cache: dict = {"fetched_at": None, "hours": None}
FORECAST_CACHE_MIN = 60


def get_hourly_forecast() -> pd.DataFrame:
    """Hourly rain + temperature for the next 7 days (UTC). Cached for 60 minutes.

    If Open-Meteo fails, returns an empty DataFrame; features then use safe defaults.
    """
    now = datetime.now(timezone.utc)
    fetched_at = _forecast_cache["fetched_at"]
    if fetched_at and now - fetched_at < timedelta(minutes=FORECAST_CACHE_MIN):
        return _forecast_cache["hours"]
    try:
        hours = _download_hourly_forecast()        # calls the URL in data-sources.md §2
    except WeatherError as error:
        logger.warning("Weather forecast unavailable: %s", error)
        return pd.DataFrame(columns=["hour_time", "rain_mm", "temperature_c"])
    _forecast_cache.update(fetched_at=now, hours=hours)
    return hours
```

### Step 2: `predictor.py`

```python
"""
predictor.py: makes forecasts with the champion model (or the baseline as a fallback).

Who calls this: routers/forecast.py, routers/health.py, scripts/snapshot_forecasts.py (Phase 7)
Why it exists:  keeps "which model is loaded" and "how to forecast a day" in one place.
"""

_state = {"model": None, "card": None, "method": "none"}   # what is loaded right now


def reload() -> dict:
    """(Re)load the champion from MongoDB. Falls back to a baseline built from recent data."""
    model, card = model_store.load_champion()
    if model is not None:
        method = "baseline" if card["model_name"] == "baseline" else "model"
        _state.update(model=model, card=card, method=method)
    elif data_days() >= 3:
        _state.update(model=fit_fallback_baseline(), card=None, method="baseline")
    else:
        _state.update(model=None, card=None, method="none")
    logger.info("Predictor loaded: method=%s version=%s", _state["method"],
                card["version"] if card else None)
    return status()


def make_slots(local_date: date) -> list[datetime]:
    """All slot start times (UTC) for one IST calendar day. 48 slots with 30-min collection."""
    tz = ZoneInfo(settings.timezone)
    start = datetime.combine(local_date, time(0, 0), tzinfo=tz)
    count = 24 * 60 // settings.collect_interval_min
    return [(start + timedelta(minutes=i * settings.collect_interval_min)).astimezone(timezone.utc)
            for i in range(count)]


def forecast_day(hotspot_id: str, local_date: date) -> dict:
    """Predicted ratio + level for every slot of one day at one hotspot."""
    if _state["method"] == "none":
        raise ApiError(409, "NOT_ENOUGH_DATA", "Forecasts start after 3 days of collected data.")

    rows = pd.DataFrame({"hotspot_id": hotspot_id, "slot_time": make_slots(local_date)})
    rows = attach_weather_forecast(rows)          # match each slot to its hour in the forecast
    features = build_features(rows)               # the SAME function used in training
    ratios = np.clip(_state["model"].predict(features), 0.0, 1.0)

    free_flow = typical_free_flow_speed(hotspot_id)   # median of last 14 days (cached)
    slots = [
        {"slot_time": slot, "local_time": to_local_hhmm(slot),
         "predicted_ratio": round(float(ratio), 3), "level": ratio_to_level(ratio),
         "predicted_speed_kmph": round(float(ratio) * free_flow, 1)}
        for slot, ratio in zip(rows["slot_time"], ratios)
    ]
    return {"slots": slots, "hints": make_hints(features, slots), **status()}
```

- `fit_fallback_baseline()` loads the last 28 days with `load_training_data()` and fits `BaselineModel`. Cache it for 1 hour.
- `attach_weather_forecast()`: floor each slot to the hour (`slot_time.dt.floor("h")`) and left-join the hourly forecast on that hour. Missing values are filled by `build_features()`.
- Date range check (today … today + 6, IST) happens in the router → `DATE_OUT_OF_RANGE`.

### Step 3: Best time

```python
def best_time(hotspot_ids: list[str], local_date: date, start: str, end: str) -> dict:
    """Average the forecasts of the junctions on a route, per slot, inside a time window."""
    per_hotspot = [forecast_day(h, local_date)["slots"] for h in hotspot_ids]
    options = []
    for slots_at_same_time in zip(*per_hotspot):            # same slot index for every hotspot
        local_time = slots_at_same_time[0]["local_time"]
        if start <= local_time < end:                       # "HH:MM" strings compare correctly
            average = sum(s["predicted_ratio"] for s in slots_at_same_time) / len(slots_at_same_time)
            options.append({"local_time": local_time, "average_ratio": round(average, 3),
                            "level": ratio_to_level(average)})
    ranked = sorted(options, key=lambda option: option["average_ratio"], reverse=True)
    return {"date": local_date.isoformat(), "hotspots": hotspot_ids, "method": _state["method"],
            "options": ranked, "best": ranked[0], "worst": ranked[-1]}
```

Router validation: 1–3 hotspots, each must exist; `from < to`; both on 30-min boundaries. Otherwise return `400 INVALID_PARAMETER` ([api.md](../reference/api.md#get-apiforecastbest-time-phase-6)).

### Step 4: Hints (simple rules)

`make_hints(features, slots)` returns at most 3 strings, following the rule table in [ml-design.md §10](../reference/ml-design.md#10-explaining-predictions):

- rain ≥ 0.5 mm in any hour → "Rain expected 17:00–19:00 — roads usually slow down in rain."
- holiday → "Public holiday (Republic Day) — traffic is usually lighter." (name from `days.special_day_name()`)
- special day → "Special day: Navratri — evenings are usually busier."
- busiest 2-hour window (lowest average ratio over 4 consecutive slots) → "Busiest expected time at this junction: 18:00–20:00."

### Step 5: Routers, health, startup

- `routers/forecast.py`: declare **`/best-time` before `/{hotspot_id}`** (same route-order rule as Phase 3).
- `routers/model.py` returns the card in the format from [api.md](../reference/api.md#get-apimodel-phase-6), or `{"status": "collecting_data", ...}` when nothing is trained.
- `routers/admin.py`: `POST /api/admin/reload-model` → `predictor.reload()`. The token check uses `secrets.compare_digest`.
- `routers/health.py`: add `"model": predictor.status()`.
- `main.py` lifespan: after `create_indexes()`, call `predictor.reload()` inside `try/except` (the server must still start if this fails).

### Step 6: Frontend, junction page forecast

Replace `CollectingDataCard` (when forecasts are available) with:

- a **date picker** with chips for "Today", "Tomorrow" and the next 5 days;
- **`ForecastChart`**: Recharts `ComposedChart`
  - x = `local_time`, y = ratio as % of free-flow speed;
  - background `ReferenceArea` bands coloured by level;
  - **solid line** = actual so far today (from history);
  - **dashed line** = forecast;
  - tooltip shows "18:00 · HIGH · ~19 km/h";
- **hints** card ("Things that affect this forecast");
- a small note with `method` and `model_version` ("Gradient Boosting · trained 17 Jan").

If the API answers `409 NOT_ENOUGH_DATA`, keep showing the collecting card.

### Step 7: Frontend, `/plan`

Follow the [wireframe](../reference/frontend-design.md#plan-plan-a-trip-phase-6):

- a multi-select of up to 3 junctions (shadcn `Command`/`Popover` or simple checkboxes), a date picker, and from/to `Select`s on 30-min steps;
- a result card with ✅ best and ⚠️ worst times, plus a bar chart (one bar per slot, coloured by level, in time order);
- remember the last choice in `localStorage` (convenient; nothing is stored on the server).

### Step 8: Frontend, `/model`

Follow [frontend-design.md](../reference/frontend-design.md#model-how-it-works-phase-6-accuracy-chart-in-phase-7). Sections 1–4 and 6 now; section 5 (tracked accuracy) comes in Phase 7.

Comparison table columns:

| Model | Avg error (km/h) | Level accuracy | Macro-F1 | vs baseline |
|---|---|---|---|---|

Highlight the champion row. Explain each column in one short line under the table. Never call level accuracy "confidence".

### Step 9: Tests

- `test_predictor.py`: replace `_state["model"]` with a fake object whose `predict()` returns a fixed array. Check that `forecast_day()` returns 48 slots, the IST `local_time` of the first slot is `"00:00"`, and the levels match the ratios.
- `make_slots()` for one date: first slot is 18:30 UTC of the previous day, last slot is 18:00 UTC.
- `best_time()` with 2 fake hotspots: correct average, sorted best first, and the window filter works.
- API: date out of range → 400 `DATE_OUT_OF_RANGE`; unknown hotspot in `hotspots=` → 400 `INVALID_PARAMETER`; method `none` → 409.
- Reload endpoint: wrong token → 401; correct token → 200.

---

## 5. Definition of Done

- [ ] `GET /api/forecast/{id}?date=` returns 48 slots with levels, speed, hints, `method` and `model_version`.
- [ ] `GET /api/forecast/best-time` works for 1–3 hotspots and validates its inputs.
- [ ] `GET /api/model` shows the real comparison table and feature importance from the model card.
- [ ] `/api/health` includes the `model` block; the server starts even if loading the model fails.
- [ ] `POST /api/admin/reload-model` works with the token and refuses without it.
- [ ] The junction page shows actual + forecast; `/plan` and `/model` work on desktop and mobile.
- [ ] The UI always says whether a forecast is from the ML model or the baseline.
- [ ] Weather forecast is cached (Open-Meteo is called at most ~once per hour by the API).
- [ ] Tests pass.

## 6. How to verify

```powershell
curl.exe "http://localhost:8000/api/forecast/paldi-cross-roads?date=2027-01-21"
curl.exe "http://localhost:8000/api/forecast/best-time?hotspots=iskcon-cross-roads,paldi-cross-roads&from=08:00&to=11:00"
curl.exe http://localhost:8000/api/model
curl.exe -X POST http://localhost:8000/api/admin/reload-model -H "X-Admin-Token: <your token>"
```

**Sanity check:** tomorrow's weekday forecast for a busy junction should dip in the morning and evening peaks. A Sunday forecast should be flatter. A day with rain in the forecast should look a bit worse at the rainy hours.

## 7. Common pitfalls

| Problem | Fix |
|---|---|
| Forecast is flat and identical every day | Model isn't using time features: check `build_features()` is called, and that the champion isn't a broken file. |
| Forecast curve is shifted by 5.5 hours | `make_slots()` built UTC midnight instead of IST midnight. Use `ZoneInfo("Asia/Kolkata")`. |
| `/api/forecast/best-time` returns 404 HOTSPOT_NOT_FOUND for "best-time" | Route order: declare `/best-time` before `/{hotspot_id}`. |
| Each forecast request is slow (1–2 s) | Weather or `typical_free_flow_speed` isn't cached; or Random Forest is very large. |
| After retraining, the API still serves the old model | Call `POST /api/admin/reload-model` (Phase 7 automates this). |
| `predict()` errors about unknown categories | A new hotspot has no training data. `OneHotEncoder(handle_unknown="ignore")` handles it, but tell users "forecast quality is lower for new junctions". |

## 8. Explain it in 3 sentences

> When someone opens a junction's forecast, the backend builds the same inputs used in training for all 48 half-hour slots of that day, including the weather forecast, and asks the champion model for the expected congestion. The trip planner averages the forecasts of up to three junctions on your route and ranks the time slots from freest to most jammed. The model page shows the real comparison of all four models against the baseline, and every forecast says whether it came from the ML model or the simple baseline.
