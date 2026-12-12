# Phase 7: Accuracy Tracking and Automation

> **Goal:** Prove the forecasts work, every day, with real numbers. Then make the project run itself: daily scoring, weekly retraining with a safety rule, clean-up, and alerts when something breaks.

| | |
|---|---|
| **Effort** | 3 days |
| **Needs** | Phase 6 (forecasts work) |
| **Unlocks** | Phase 8 |

---

## 1. Why this phase matters

A test-set score from training day is a **promise**. Checking each day's forecast against what really happened is **proof**. After this phase the model page can say "over the last 30 days our forecasts got the level right 73% of the time, and the simple average got it right 66% of the time", and that number is measured, not estimated.

Automation means nobody has to remember to retrain or check on the collector. GitHub runs the jobs and emails you when one fails.

## 2. Prerequisites

- Phase 6 done: `predictor.forecast_day()` works, and a champion (or the fallback baseline) exists.
- GitHub secrets `MONGODB_URI` and `MONGODB_DB` already set (Phase 2).
- For the reload step: `BACKEND_URL` and `ADMIN_TOKEN` secrets. Add them when the backend is deployed (Phase 8); until then that step is skipped automatically.
- Read [data-model.md §2.6–2.7](../reference/data-model.md#26-forecast_snapshots-phase-7) and [ml-design.md §7](../reference/ml-design.md#7-picking-the-champion) (rule 5: promotion).

## 3. Deliverables

| File | Description |
|---|---|
| `backend/app/services/predictor.py` | + `predict_ratios(model, hotspot_id, local_date)` (shared by forecasts and snapshots) |
| `backend/scripts/snapshot_forecasts.py` | Saves today's forecast + baseline guess for every hotspot |
| `backend/scripts/score_forecasts.py` | Compares yesterday's saved forecasts with real readings → `forecast_scores` |
| `backend/app/services/accuracy.py` | `get_recent_scores(days)` for the API |
| `backend/app/routers/model.py` | + `GET /api/model/accuracy` |
| `backend/scripts/train_models.py` | + `--weekly` mode with the promotion rule |
| `backend/app/ml/model_store.py` | + `cleanup_old_models(keep=8)` |
| `backend/scripts/set_champion.py` | List versions and roll back by hand |
| `backend/scripts/data_report.py` | + `--fail-if-stale` |
| `backend/app/db.py` | TTL index on `collection_runs` (90 days) |
| `.github/workflows/daily.yml` | 00:15 IST: score → snapshot → freshness check |
| `.github/workflows/train.yml` | Sunday 03:00 IST: retrain → maybe promote → reload API |
| `frontend/app/model/page.tsx` | + section 5: tracked accuracy chart |
| Tests | `test_score_forecasts.py`, `test_promotion.py`, `test_api_accuracy.py` |

---

## 4. Steps

### Step 1: A shared "predict one day" function

Phase 6's `forecast_day()` builds rows, features and predictions in one go. Pull the middle part out so the snapshot script can run **both** the champion and the baseline on exactly the same inputs:

```python
def predict_ratios(model, hotspot_id: str, local_date: date) -> np.ndarray:
    """Predicted congestion ratio (0–1) for every slot of one IST day, using any model."""
    rows = pd.DataFrame({"hotspot_id": hotspot_id, "slot_time": make_slots(local_date)})
    features = build_features(attach_weather_forecast(rows))
    return np.clip(model.predict(features), 0.0, 1.0)
```

`forecast_day()` now calls `predict_ratios(_state["model"], ...)`. Also add a tiny `current_model()` that returns `_state["model"]`, so scripts don't touch `_state` directly. Run the Phase 6 tests again; nothing else should change.

> Helper names in this phase's sketches (`load_readings_for_day`, `save_refitted`, `days_with_data`…) are suggestions. Keep each one small and give it a docstring.

### Step 2: `scripts/snapshot_forecasts.py`

```python
"""
snapshot_forecasts.py: saves today's forecasts so tomorrow we can check them against reality.

Run by: .github/workflows/daily.yml at 00:15 IST (or by hand).
Why:    accuracy measured once at training time is a promise; measured every day, it's proof.
"""


def snapshot_day(local_date: date) -> int:
    """Save champion + baseline forecasts for every active hotspot. Returns slots saved."""
    status = predictor.reload()
    if status["method"] == "none":
        logger.info("No model and not enough data yet; nothing to snapshot.")
        return 0

    baseline = predictor.fit_fallback_baseline()          # the simple guess, for comparison
    made_at = datetime.now(timezone.utc)
    operations = []
    for hotspot in load_hotspots(active_only=True):
        model_ratios = predictor.predict_ratios(predictor.current_model(), hotspot["id"], local_date)
        baseline_ratios = predictor.predict_ratios(baseline, hotspot["id"], local_date)
        for slot_time, ratio, base in zip(make_slots(local_date), model_ratios, baseline_ratios):
            key = {"hotspot_id": hotspot["id"], "slot_time": slot_time, "made_on": local_date.isoformat()}
            values = {
                "made_at": made_at,
                "model_version": status["model_version"],
                "method": status["method"],
                "predicted_ratio": round(float(ratio), 3),
                "predicted_level": ratio_to_level(ratio),
                "baseline_ratio": round(float(base), 3),
                "baseline_level": ratio_to_level(base),
            }
            operations.append(UpdateOne(key, {"$set": values}, upsert=True))
    get_db()["forecast_snapshots"].bulk_write(operations)
    return len(operations)
```

- Default date: **today in IST**. Option `--date YYYY-MM-DD` for testing.
- It runs at 00:15 IST, so the 00:00 slot has technically started. That's fine: the model never looks at live readings, so it can't "peek".
- Running it twice overwrites the same documents (upsert on the unique key), with no duplicates.
- Add the indexes from [data-model.md §2.6](../reference/data-model.md#26-forecast_snapshots-phase-7) to `create_indexes()`.

### Step 3: `scripts/score_forecasts.py`

```python
def score_day(local_date: date) -> dict | None:
    """Compare the forecasts saved for one IST day with what really happened."""
    database = get_db()
    snapshots = pd.DataFrame(list(database["forecast_snapshots"].find(
        {"made_on": local_date.isoformat()}, {"_id": 0})))
    if snapshots.empty:
        logger.info("No snapshots for %s; nothing to score.", local_date)
        return None

    readings = load_readings_for_day(local_date)          # hotspot_id, slot_time, congestion_ratio
    both = snapshots.merge(readings, on=["hotspot_id", "slot_time"], how="inner")
    if both.empty:
        logger.warning("Snapshots exist for %s but no matching readings.", local_date)
        return None

    both["true_level"] = both["congestion_ratio"].map(ratio_to_level)
    score = {
        "date": local_date.isoformat(),
        "scored_at": datetime.now(timezone.utc),
        "model_version": snapshots["model_version"].iloc[0],
        **accuracy_numbers(both),                           # see below
        "per_hotspot": [
            {"hotspot_id": hotspot_id, **accuracy_numbers(group, include_baseline=False)}
            for hotspot_id, group in both.groupby("hotspot_id")
        ],
    }
    database["forecast_scores"].replace_one({"date": score["date"]}, score, upsert=True)
    return score


def accuracy_numbers(rows: pd.DataFrame, include_baseline: bool = True) -> dict:
    """MAE of the ratio + share of slots with the right level (model, and optionally baseline)."""
    numbers = {
        "n_slots": len(rows),
        "mae_ratio": round(float((rows["congestion_ratio"] - rows["predicted_ratio"]).abs().mean()), 4),
        "level_accuracy": round(float((rows["predicted_level"] == rows["true_level"]).mean()), 4),
    }
    if include_baseline:
        numbers["baseline_mae_ratio"] = round(float((rows["congestion_ratio"] - rows["baseline_ratio"]).abs().mean()), 4)
        numbers["baseline_level_accuracy"] = round(float((rows["baseline_level"] == rows["true_level"]).mean()), 4)
    return numbers
```

- Default date: **yesterday in IST**. Use `--date` to re-score or fill in a missed day.
- Only slots that have **both** a snapshot and a real reading count (`n_slots`). A missed collection doesn't count as a wrong forecast.
- The real level comes from the ratio only (no `road_closure`), the same rule as training ([phase 5](phase-5-ml-pipeline.md#step-5-evaluatepy)).

### Step 4: `GET /api/model/accuracy`

```python
def get_recent_scores(days: int) -> dict:
    """The last `days` daily scores (oldest first) plus simple averages for the headline."""
    scores = list(get_db()["forecast_scores"]
                  .find({}, {"_id": 0, "per_hotspot": 0, "scored_at": 0})
                  .sort("date", -1).limit(days))
    scores.reverse()                                       # oldest first, ready for a chart
    if not scores:
        return {"days": [], "summary": {"days_scored": 0}}
    return {
        "days": scores,
        "summary": {
            "days_scored": len(scores),
            "avg_level_accuracy": round(mean(s["level_accuracy"] for s in scores), 3),
            "avg_baseline_level_accuracy": round(mean(s["baseline_level_accuracy"] for s in scores), 3),
        },
    }
```

Router: `days: int = Query(30, ge=1, le=90)`. Out-of-range values give `422 VALIDATION_ERROR` automatically. The response format is in [api.md](../reference/api.md#get-apimodelaccuracydays30-phase-7). The summary is a plain average of the daily values, which is easy to explain.

### Step 5: Freshness check: `data_report.py --fail-if-stale`

Add a flag that turns the report into an alarm. It **exits with code 1** (so the workflow fails and GitHub emails you) when:

- the newest reading is **older than 2 hours**, or
- any active hotspot is **below 80% filled** over the report period.

Print the reason clearly, e.g. `STALE: newest reading is 5h 10m old (2027-01-21 09:30 IST)`.

> The API's health badge uses a tighter rule (2 × interval + 15 min) because it shows the current state. This check runs once a day and only needs to catch real outages, so it uses a looser limit to avoid false alarms.

### Step 6: `.github/workflows/daily.yml`

```yaml
name: Daily forecast check

on:
  schedule:
    - cron: "45 18 * * *"      # 18:45 UTC = 00:15 IST, just after midnight in Ahmedabad
  workflow_dispatch: {}

concurrency:
  group: daily
  cancel-in-progress: false

jobs:
  daily:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    defaults:
      run:
        working-directory: backend
    env:
      MONGODB_URI: ${{ secrets.MONGODB_URI }}
      MONGODB_DB: ${{ secrets.MONGODB_DB }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
          cache: pip
          cache-dependency-path: backend/requirements.txt
      - run: pip install -r requirements.txt

      - name: Score yesterday's forecasts
        run: python -m scripts.score_forecasts

      - name: Save today's forecasts
        if: ${{ !cancelled() }}            # run even if scoring failed
        run: python -m scripts.snapshot_forecasts

      - name: Check that data is still arriving
        if: ${{ !cancelled() }}
        run: python -m scripts.data_report --days 1 --fail-if-stale
```

**Order matters:** score yesterday first, then snapshot today. Each step runs even if an earlier one failed, so one problem doesn't hide another.

### Step 7: Weekly retrain with a safety rule

New mode: `python -m scripts.train_models --weekly`.

```python
def weekly_retrain() -> str:
    """Retrain on all data; replace the champion only if the new pick is at least as good.

    Returns "first", "promoted" or "kept" (printed, and visible in the Actions log).
    """
    data = load_training_data()
    current_model, current_card = load_champion()
    if current_card is None:
        train_first_champion(data)                    # same as Phase 5's normal run
        return "first"

    # Test on the days since the current champion was trained: nobody has seen them.
    test_from = date.fromisoformat(current_card["training_data"]["to"]) + timedelta(days=1)
    if days_with_data(data, since=test_from) < 3:
        logger.info("Fewer than 3 new days since %s; keeping the current champion.", test_from)
        return "kept"

    run = train_and_compare(data, test_from=test_from)
    pick = choose_champion(run["results"])                 # same ≥5%-vs-baseline rule
    new_mae = run["results"][pick]["mae_ratio"]
    old_mae = evaluate_model(current_model, run["X_test"], run["test_rows"])["mae_ratio"]

    promoted = new_mae <= old_mae
    note = (f"Weekly retrain: {'promoted' if promoted else 'not promoted'} "
            f"({new_mae:.3f} vs current {old_mae:.3f} on {run['test_days']} new days)")
    version = save_refitted(pick, run, data, notes=note)   # refit on ALL data, card, GridFS
    if promoted:
        set_champion(version)
    logger.info(note)
    cleanup_old_models(keep=8)
    return "promoted" if promoted else "kept"
```

Changes this needs in Phase 5 code:

- `split_by_time(data, test_from=None)`: if `test_from` is given, test days are all days `>= test_from`; otherwise use the normal "newest 20%, at least 3" rule.
- `train_and_compare(data, quick=False, test_from=None)` passes it through, and also returns `X_test` and `test_days`.

The non-promoted model is **still saved** (with `is_champion: false`), so you can inspect it or switch to it by hand.

### Step 8: Housekeeping

**Keep the last 8 model files** (in `model_store.py`):

```python
def cleanup_old_models(keep: int = 8) -> int:
    """Delete old model files. Keeps the newest `keep` files and always the champion.

    The card stays in model_registry (it's tiny and keeps the history); only the file goes.
    """
    registry = get_db()["model_registry"]
    cards = list(registry.find({"gridfs_id": {"$ne": None}}).sort("created_at", -1))
    removed = 0
    for card in cards[keep:]:
        if card.get("is_champion"):
            continue
        _bucket().delete(card["gridfs_id"])
        registry.update_one({"_id": card["_id"]}, {"$set": {"gridfs_id": None}})
        removed += 1
    return removed
```

**Auto-delete old collection runs** (in `create_indexes()`): replace the plain `started_at` index with a TTL index.

```python
NINETY_DAYS_S = 90 * 24 * 60 * 60
database["collection_runs"].create_index("started_at", expireAfterSeconds=NINETY_DAYS_S)
```

> MongoDB refuses to change an existing index's options. Drop the old one **once** first: `get_db()["collection_runs"].drop_index("started_at_1")`, then restart. TTL only works on real dates, which `started_at` is.

### Step 9: `.github/workflows/train.yml`

```yaml
name: Weekly retrain

on:
  schedule:
    - cron: "30 21 * * 6"      # Saturday 21:30 UTC = Sunday 03:00 IST (quiet roads, few users)
  workflow_dispatch: {}

concurrency:
  group: train
  cancel-in-progress: false

jobs:
  train:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    defaults:
      run:
        working-directory: backend
    env:
      MONGODB_URI: ${{ secrets.MONGODB_URI }}
      MONGODB_DB: ${{ secrets.MONGODB_DB }}
      BACKEND_URL: ${{ secrets.BACKEND_URL }}
      ADMIN_TOKEN: ${{ secrets.ADMIN_TOKEN }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
          cache: pip
          cache-dependency-path: backend/requirements.txt
      - run: pip install -r requirements.txt

      - name: Retrain, compare, maybe promote
        run: python -m scripts.train_models --weekly

      - name: Tell the API to load the champion
        if: env.BACKEND_URL != ''           # skipped until the backend is deployed (Phase 8)
        run: >
          curl --fail --silent --show-error
          --retry 5 --retry-delay 30 --retry-all-errors --max-time 120
          -X POST "$BACKEND_URL/api/admin/reload-model"
          -H "X-Admin-Token: $ADMIN_TOKEN"
```

- The reload runs **every week**, promoted or not. Reloading the same model is harmless and keeps the workflow simple.
- `--retry` covers Render's cold start (the first request after sleeping can take ~1 minute).
- Secrets are passed as environment variables, never typed into the command. GitHub also hides them in logs.

### Step 10: Manual rollback: `scripts/set_champion.py`

```
python -m scripts.set_champion --list
  version                          model               MAE    champion  file
  2027-01-24-gradient_boosting     gradient_boosting   0.074  yes       yes
  2027-01-17-gradient_boosting     gradient_boosting   0.076            yes
  2027-01-10-random_forest         random_forest       0.081            no (cleaned up)

python -m scripts.set_champion 2027-01-17-gradient_boosting
```

It refuses versions without a file (`gridfs_id` is null). Afterwards, reload the API (see [runbook.md](../guides/runbook.md)).

### Step 11: Frontend, tracked accuracy on `/model`

Add section 5 from the [model page design](../reference/frontend-design.md#model-how-it-works-phase-6-accuracy-chart-in-phase-7):

- **Headline:** "Over the last **14** days, forecasts got the traffic level right **73%** of the time. The simple average: **66%**."
- **Line chart** (Recharts): x = date, y = level accuracy %. A solid line for the forecast and a dashed grey line for the baseline. Add a `ReferenceLine` where `model_version` changes, labelled "new model".
- Under the chart, one line explaining "level right" in plain words, and the number of slots checked.
- **Empty state:** "Tracking starts the day after the first forecast is saved. Check back tomorrow."
- `useModelAccuracy(days)` in `hooks/use-api.ts`, refreshing every hour (scores change once a day).

Optional: on the junction page, next to the forecast note, show "Last 7 days at this junction: 77% right" using `per_hotspot` (needs a small `?hotspot=` filter on the endpoint).

### Step 12: Know when something breaks

| What breaks | How you find out |
|---|---|
| Collector stops | `daily.yml` freshness check fails → GitHub email |
| Daily scoring / snapshot fails | Workflow fails → GitHub email |
| Weekly training fails | Workflow fails → GitHub email |
| GitHub disables schedules (60 days without commits in a public repo) | Freshness check can't run either → no email! Keep committing, and see the [runbook](../guides/runbook.md#github-schedules-stopped). Phase 8's cron-job.org ping also emails you when the API is down. |
| Model gets worse over time | The accuracy chart drops towards the baseline line. Look at it weekly. |

> GitHub sends scheduled-workflow failure emails to the person who **last changed the `cron:` line** of that workflow. Check **Settings → Notifications → Actions** in your GitHub account.

Add status badges for the three workflows to the root README (Phase 8).

### Step 13: Tests

- `test_score_forecasts.py` (mongomock): insert 4 snapshots + 3 matching readings for one day → `n_slots == 3`; known numbers give the expected MAE and accuracy; re-scoring the same day replaces the score instead of adding a second one.
- `test_promotion.py`: fake current champion with MAE 0.08 → a candidate with 0.07 is promoted, a candidate with 0.09 is kept. Also: fewer than 3 new days → `"kept"` without training.
- `split_by_time(..., test_from=...)`: test rows are exactly the days `>= test_from`.
- `cleanup_old_models`: never removes the champion (test with a fake bucket).
- `test_api_accuracy.py`: empty collection → `days_scored: 0`; `days=0` → 422; results come back oldest first.

---

## 5. Definition of Done

- [ ] `daily.yml` runs at 00:15 IST: yesterday is scored, today is snapshotted, and the freshness check passes.
- [ ] After a week, `forecast_scores` has ~7 documents with model and baseline numbers.
- [ ] `GET /api/model/accuracy` returns them; `/model` shows the tracked accuracy chart with the baseline line.
- [ ] `train.yml` runs on Sunday; the log ends with `promoted`, `kept` or `first`; the champion only changes when the rule allows it.
- [ ] Old model files are cleaned up (≤ 8 files + champion); `collection_runs` has a TTL index.
- [ ] `set_champion.py --list` and rollback work.
- [ ] Stopping the collector on purpose (disable `collect.yml` for 3 hours) makes the next freshness check fail, and you get an email.
- [ ] Tests pass.

## 6. How to verify

```powershell
cd backend
python -m scripts.snapshot_forecasts                        # today
python -m scripts.score_forecasts --date 2027-01-20         # a day that has snapshots + readings
curl.exe "http://localhost:8000/api/model/accuracy?days=30"
python -m scripts.train_models --weekly
python -m scripts.set_champion --list
python -m scripts.data_report --days 1 --fail-if-stale; echo "exit code: $LASTEXITCODE"
```

On GitHub: **Actions → Daily forecast check → Run workflow**, then the same for **Weekly retrain**. Both should go green.

**Sanity check:** the model's daily level accuracy should usually be **above** the baseline line. If it's below for many days in a row, the model is not helping. See "odd forecasts" in the runbook.

## 7. Common pitfalls

| Problem | Fix |
|---|---|
| Score merge finds 0 rows | One side has tz-naive times. Connect with `tz_aware=True` and keep `slot_time` UTC-aware everywhere. |
| Scores for "yesterday" use the wrong day | "Yesterday" was computed in UTC. Use `datetime.now(ZoneInfo("Asia/Kolkata")).date() - timedelta(days=1)`. |
| `IndexOptionsConflict` at startup | The old non-TTL `started_at` index exists. Drop it once (Step 8). |
| Weekly run always says "kept" | Expected if the current champion is still the best. Read the note: if the new MAE is only a bit worse every week, that's fine. |
| Reload step fails with 401 | `ADMIN_TOKEN` secret on GitHub ≠ the one on Render. Set both again from the same value. |
| Reload step fails with timeout | Render was asleep; increase `--retry`, or check the keep-warm ping (Phase 8). |
| Daily run happens at a strange time | GitHub delays schedules (sometimes by an hour). Fine: the scripts use IST dates, not the run time. |
| Model accuracy looks great but the baseline is just as good | That's an honest result. The model card and `/model` page should say so. |

## 8. Explain it in 3 sentences

> Every night just after midnight, a GitHub job saves today's forecast for every junction (from the model and from the simple average) and then compares yesterday's saved forecast with what TomTom actually measured, storing the daily accuracy. Every Sunday another job retrains all models, tests them on the last week that no model has seen, and only replaces the current model if the new one is at least as accurate, then tells the live API to load it. If data stops arriving or any job fails, GitHub emails us, and the model page shows the measured accuracy next to the baseline so anyone can see whether the ML is actually helping.
