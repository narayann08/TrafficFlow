# Phase 5: ML Pipeline (dataset, features, 4 models, honest evaluation)

> **Goal:** Turn the collected readings into a training dataset. Build features with one shared function, train **Baseline, KNN, Random Forest and Gradient Boosting**, compare them fairly on the most recent days, and save the champion (with its model card) to MongoDB.

| | |
|---|---|
| **Effort** | 3–4 days |
| **Needs** | Phase 2 **and ≥ 14 days of collected data** (ideally ≥ 90% filled) |
| **Unlocks** | Phase 6 |

> ⛔ **Data gate:** run `python -m scripts.data_report --days 14` against production. Start only if `days with data ≥ 14` and most hotspots are ≥ 90% filled. Until then, work on Phases 3–4.

---

## 1. Why this phase matters

This is the "ML" in the project, and the part examiners ask about most. The goal isn't the fanciest model. It's an **honest answer** to: *"Does machine learning predict Ahmedabad's congestion better than simply using the historical average, and by how much?"*

Read [reference/ml-design.md](../reference/ml-design.md) **completely** before starting. It is the spec for this phase.

## 2. Prerequisites

- ≥ 14 days of data (gate above).
- `app/levels.py`, `app/services/days.py`, `app/services/weather.py` exist (Phases 1–2).

## 3. Deliverables

| File | Description |
|---|---|
| `backend/notebooks/01-explore.ipynb` (optional) | Data exploration with charts. **Clear outputs before committing** (raw data must not end up in git). |
| `backend/app/ml/dataset.py` | `load_training_data()`: readings + weather → one DataFrame |
| `backend/app/ml/features.py` | `build_features()`, the **only** place features are computed |
| `backend/app/ml/baseline.py` | `BaselineModel` |
| `backend/app/ml/evaluate.py` | `compute_metrics()`, `level_confusion_matrix()` |
| `backend/app/ml/train.py` | `split_by_time()`, `make_candidates()`, `train_and_compare()`, `choose_champion()` |
| `backend/app/ml/model_store.py` | `save_model()`, `load_champion()`, `set_champion()` (GridFS) |
| `backend/scripts/train_models.py` | CLI: train, print the comparison table, save |
| `backend/tests/test_features.py`, `test_baseline.py`, `test_evaluate.py`, `test_train_smoke.py` | Tests |

---

## 4. Steps

### Step 1: Explore the data (½ day)

Questions to answer, ideally with a chart each:

1. For each hotspot, what does the average ratio by hour look like, weekday vs weekend? (You should see morning and evening dips.)
2. How often is each **level** reached? Do the thresholds in `levels.py` make sense? (E.g. "heavy" appears at the worst junctions in peak hours, and almost never at night.)
3. How many rows have `confidence < 0.5`, and when (probably night)?
4. Any hotspot whose data looks strange (always 1.0, or always low)? Its point may need re-checking (Phase 1, Step 4).
5. Any days with big gaps?

Write the answers as 5–10 bullet points into the notebook's first cell, or a short section in the [explaining guide](../guides/explaining-trafficflow.md). If you change the level thresholds, do it **now**. Record it in the decisions log and re-compute `level` in `readings` with a one-off script.

> **Keep all rows** at first, including low-confidence ones. Only add a filter (e.g. `MIN_CONFIDENCE = 0.5`) if exploration shows those rows are clearly wrong, and record why.

### Step 2: `dataset.py`

```python
def load_training_data() -> pd.DataFrame:
    """All readings joined with the weather at (or just before) the same time.

    Returns columns: hotspot_id, slot_time (UTC), local_date (IST), congestion_ratio,
    free_flow_speed_kmph, rain_mm, temperature_c. Sorted by slot_time.
    """
    readings = pd.DataFrame(list(get_db()["readings"].find(
        {}, {"_id": 0, "hotspot_id": 1, "slot_time": 1, "congestion_ratio": 1, "free_flow_speed_kmph": 1})))
    weather = pd.DataFrame(list(get_db()["weather"].find(
        {}, {"_id": 0, "slot_time": 1, "rain_mm": 1, "temperature_c": 1})))

    readings["slot_time"] = pd.to_datetime(readings["slot_time"], utc=True)
    weather["slot_time"] = pd.to_datetime(weather["slot_time"], utc=True)
    readings = readings.sort_values("slot_time")
    weather = weather.sort_values("slot_time")

    # For each reading, take the latest weather at or before it, if within 60 minutes.
    data = pd.merge_asof(readings, weather, on="slot_time",
                         direction="backward", tolerance=pd.Timedelta("60min"))
    data["local_date"] = data["slot_time"].dt.tz_convert(settings.timezone).dt.date
    return data.reset_index(drop=True)
```

### Step 3: `features.py`

Implement `build_features()` exactly as in [ml-design.md §3](../reference/ml-design.md#3-inputs-features), with the constants `CATEGORICAL_FEATURES`, `NUMERIC_FEATURES`, `DEFAULT_TEMPERATURE_C`.

Tests (`test_features.py`):

```python
def test_features_use_indian_time():
    rows = pd.DataFrame({
        "hotspot_id": ["paldi-cross-roads"],
        "slot_time": pd.to_datetime(["2027-01-20T03:30:00Z"], utc=True),   # = 09:00 IST
        "rain_mm": [0.0], "temperature_c": [22.0],
    })
    features = build_features(rows)
    assert features.loc[0, "hour"] == 9
    assert features.loc[0, "minute_of_day"] == 540
    assert features.loc[0, "day_of_week"] == 2       # Wednesday


def test_republic_day_is_a_holiday():
    rows = pd.DataFrame({
        "hotspot_id": ["paldi-cross-roads"],
        "slot_time": pd.to_datetime(["2027-01-26T06:30:00Z"], utc=True),
        "rain_mm": [None], "temperature_c": [None],
    })
    features = build_features(rows)
    assert features.loc[0, "is_holiday"] == 1
    assert features.loc[0, "rain_mm"] == 0.0          # missing weather → safe default
```

### Step 4: `baseline.py`

Implement `BaselineModel` from [ml-design.md §4](../reference/ml-design.md#the-baseline). Test that it returns the training average for a seen (hotspot, day type, slot) combination, and falls back to the hotspot average for an unseen one.

### Step 5: `evaluate.py`

```python
LEVEL_ORDER = ["low", "normal", "high", "heavy"]


def compute_metrics(true_ratio: np.ndarray, predicted_ratio: np.ndarray,
                    free_flow_speed_kmph: np.ndarray) -> dict:
    """All the numbers we report for one model on one test set."""
    predicted_ratio = np.clip(predicted_ratio, 0.0, 1.0)
    true_levels = [ratio_to_level(r) for r in true_ratio]
    predicted_levels = [ratio_to_level(r) for r in predicted_ratio]
    return {
        "mae_ratio": round(float(mean_absolute_error(true_ratio, predicted_ratio)), 4),
        "mae_speed_kmph": round(float(np.mean(np.abs(true_ratio - predicted_ratio) * free_flow_speed_kmph)), 2),
        "level_accuracy": round(float(accuracy_score(true_levels, predicted_levels)), 4),
        "macro_f1": round(float(f1_score(true_levels, predicted_levels, labels=LEVEL_ORDER,
                                         average="macro", zero_division=0)), 4),
    }
```

> Level metrics use the **real** level from the ratio only (no `road_closure`), so the comparison is like-for-like.

### Step 6: `train.py`

The whole flow, function by function:

```python
def train_and_compare(data: pd.DataFrame, quick: bool = False) -> dict:
    """Train the 4 models on old days, test on the newest days, return all results."""
    train_rows, test_rows = split_by_time(data)                        # ml-design.md §5
    X_train, y_train = build_features(train_rows), train_rows["congestion_ratio"]
    X_test, y_test = build_features(test_rows), test_rows["congestion_ratio"]

    results = {"baseline": evaluate_model(BaselineModel().fit(X_train, y_train), X_test, test_rows)}

    for name, (pipeline, grid) in make_candidates(quick).items():      # ml-design.md §4
        search = GridSearchCV(pipeline, grid, cv=TimeSeriesSplit(n_splits=3),
                              scoring="neg_mean_absolute_error", n_jobs=-1)
        search.fit(X_train, y_train)          # rows are sorted by time → TimeSeriesSplit is valid
        results[name] = evaluate_model(search.best_estimator_, X_test, test_rows)
        results[name]["best_params"] = search.best_params_

    add_vs_baseline(results)                  # fills vs_baseline_pct for every model
    return {"results": results, "train_rows": train_rows, "test_rows": test_rows}
```

```python
MIN_IMPROVEMENT_PCT = 5.0


def choose_champion(results: dict) -> str:
    """Best ML model by MAE, but only if it beats the baseline by ≥ 5%. Otherwise 'baseline'."""
    ml_names = ["knn", "random_forest", "gradient_boosting"]
    best = min(ml_names, key=lambda name: results[name]["mae_ratio"])
    return best if results[best]["vs_baseline_pct"] >= MIN_IMPROVEMENT_PCT else "baseline"
```

After choosing:

1. **Re-fit the champion on all data** (train + test), using its best settings.
2. **Permutation importance** on the test set (fit on train rows only for this step), giving the top 10 features.
3. **Build the model card** (fields: [data-model.md §2.4](../reference/data-model.md#24-model_registry)).
4. **Check the size.** Serialize the model and check it is under 50 MB.

`quick=True` uses tiny grids (one value each) so tests run in seconds.

### Step 7: `model_store.py`

```python
"""
model_store.py: saves and loads trained models in MongoDB (GridFS bucket "models").

Why not files on disk: Render's free server forgets its disk on every redeploy,
and model files don't belong in git.
"""
import io

import gridfs
import joblib

from app.db import get_db


def _bucket() -> gridfs.GridFS:
    return gridfs.GridFS(get_db(), collection="models")


def save_model(model, card: dict) -> str:
    """Store the model file + its card. Returns the version string."""
    buffer = io.BytesIO()
    joblib.dump(model, buffer)
    file_id = _bucket().put(buffer.getvalue(), filename=card["version"])
    get_db()["model_registry"].insert_one({**card, "gridfs_id": file_id,
                                           "file_size_mb": round(len(buffer.getvalue()) / 1e6, 2)})
    return card["version"]


def set_champion(version: str) -> None:
    """Mark exactly one version as the champion."""
    registry = get_db()["model_registry"]
    registry.update_many({}, {"$set": {"is_champion": False}})
    registry.update_one({"version": version}, {"$set": {"is_champion": True}})


def load_champion():
    """Return (model, card) for the champion, or (None, None) if nothing is trained yet."""
    card = get_db()["model_registry"].find_one({"is_champion": True}, {"_id": 0})
    if card is None:
        return None, None
    model = joblib.load(io.BytesIO(_bucket().get(card["gridfs_id"]).read()))
    return model, card
```

Version format: `YYYY-MM-DD-<model_name>`, e.g. `2027-01-17-gradient_boosting`. Add `-2`, `-3`… if you train twice in one day.

### Step 8: `scripts/train_models.py`

```
python -m scripts.train_models            # train, print table, save champion
python -m scripts.train_models --dry-run  # train + print only (nothing saved)
```

Example output (**numbers made up**, yours will differ):

```
Training data: 2026-12-28 → 2027-01-16 (20 days, 9,480 rows, 10 hotspots)
Test days (newest): 2027-01-13 … 2027-01-16 (4 days)

model               MAE ratio  MAE km/h  level acc  macro F1  vs baseline
baseline            0.092      3.6       68.0%      0.55        —
knn                 0.088      3.4       69.1%      0.56       +4.3%
random_forest       0.079      3.1       72.9%      0.61      +14.1%
gradient_boosting   0.076      2.9       74.2%      0.63      +17.4%   ← champion

Champion confusion matrix (rows = real, cols = predicted):
          low  normal  high  heavy
low       612      48     6      0
normal     71     180    35      2
...
Top features: minute_of_day 0.041, hotspot_id 0.033, day_of_week 0.012, rain_mm 0.004 ...
Model size: 1.8 MB. Saved as 2027-01-17-gradient_boosting (champion).
```

Run it against **production data** (`MONGODB_DB=trafficflow`) from your laptop. Training only reads readings and writes to `model_registry` + GridFS.

### Step 9: Tests

- `test_train_smoke.py`: make a **synthetic** dataset (e.g. 2 hotspots × 20 days × 48 slots, ratio = a smooth daily curve + noise, lower on weekdays at 9:00 and 18:00). Run `train_and_compare(data, quick=True)`. Assert that all 4 models produce metrics, and that the ML models beat the baseline on this easy pattern (or at least don't crash).
- `test_evaluate.py`: perfect predictions give MAE 0 and accuracy 1.0.
- Model store: test manually against `trafficflow_dev` (GridFS isn't fully supported by mongomock).

---

## 5. Definition of Done

- [ ] Exploration done; findings written down; thresholds confirmed (or changed and recorded).
- [ ] `build_features()` is the only feature code; its tests pass (IST hours, holidays, missing weather).
- [ ] `python -m scripts.train_models` prints the comparison table for all 4 models.
- [ ] The split is **by date** (newest days = test). Tuning uses `TimeSeriesSplit`. No random shuffling anywhere.
- [ ] A champion is saved in GridFS + `model_registry` with a complete model card, `is_champion: true`, and size < 50 MB.
- [ ] If no ML model beat the baseline by ≥5%, the baseline is the champion, **and that's documented honestly**.
- [ ] `load_champion()` returns a model that can `predict()` on `build_features()` output.
- [ ] Tests pass; training takes < 2 minutes.

## 6. How to verify

```powershell
cd backend
pytest -q tests/test_features.py tests/test_baseline.py tests/test_evaluate.py tests/test_train_smoke.py
$env:MONGODB_DB = "trafficflow"; python -m scripts.train_models --dry-run
python -m scripts.train_models
python -c "from app.ml.model_store import load_champion; m, c = load_champion(); print(c['version'], c['model_name'])"
```

## 7. Common pitfalls

| Problem | Fix |
|---|---|
| Test score suspiciously high (> 95% level accuracy) | Check for leakage: random split? a feature computed from the target? current speed used as input? |
| `TimeSeriesSplit` folds look random | Rows weren't sorted by `slot_time` before `fit`. |
| KNN much worse than everything | Expected-ish. Make sure scaling is inside the Pipeline. One-hot hotspots + scaled numbers is the setup. |
| Feature mismatch error when predicting | You built features differently somewhere. Always call `build_features()`. |
| Model won't load later ("incompatible version") | scikit-learn version changed. Versions are pinned in `requirements.txt` (Phase 0). The card stores `library_versions`. |
| Random Forest file is 200 MB | Lower `max_depth` / `n_estimators`, or raise `min_samples_leaf`; retrain. |
| Notebook committed with data tables in outputs | Clear all outputs before committing (Jupyter: *Edit → Clear All Outputs*). |

## 8. Explain it in 3 sentences

> We turn each saved reading into model inputs (junction, Indian time of day, weekday, holiday or festival, rain and temperature) with one shared function, so training and live forecasting always match. We train four models (a simple historical-average baseline, KNN, Random Forest and Gradient Boosting) on older days and test them on the newest days they've never seen, just like real use. The model with the lowest error wins, but only if it beats the simple baseline by at least 5%, and it's saved to the database together with a "model card" of its scores.
