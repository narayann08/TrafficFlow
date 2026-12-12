# ML Design

This document explains **what the models predict, from what, how we test them honestly, and how the app picks which one to use**. The words are kept plain on purpose. If a term is new, see [glossary.md](../guides/glossary.md).

---

## 1. The question the ML answers

> "At junction **X**, on date **D**, at time **T** (30-min slot), how fast will traffic move compared with an empty road?"

The models make a forecast **hours or days ahead**, so they may only use information **we know in advance**: the junction, the time, the day, holidays/events and the weather forecast. They do **not** use the current speed. That would be a different, short-term problem ("nowcasting"), listed as a stretch idea in [phase-9](../specs/phase-9-stretch-ideas.md).

## 2. What we predict (the target)

```
congestion_ratio = current_speed_kmph / free_flow_speed_kmph      (clipped to 0 … 1)
```

| Ratio | Meaning |
|---|---|
| 1.0 | Moving at full free-flow speed (empty road) |
| 0.5 | Moving at half the normal speed |
| 0.2 | Crawling |

We predict the **ratio (a number)**, so this is **regression**. We then turn it into the four levels people understand:

| Level | Ratio range | Label in UI | Colour |
|---|---|---|---|
| `low` | ≥ 0.80 | Low — free flowing | green |
| `normal` | 0.60 – 0.79 | Normal — moderate | yellow |
| `high` | 0.40 – 0.59 | High — slow | red |
| `heavy` | < 0.40 **or** road closed | Heavy — jammed | dark red |

These thresholds are **starting values**. They live in **one place**, `backend/app/levels.py`. Check them in the Phase 5 data exploration, for example: does "heavy" happen a few times a day at the worst junctions, and almost never at 3 a.m.? Change them only before the first real training run, and record the change in the decisions log.

**Why regression instead of classifying the 4 levels directly (like v1)?**
1. A number carries more information. Predicting 0.61 vs 0.59 is "almost the same", but as classes, "normal" vs "high" looks like a total miss.
2. We can show **predicted speed in km/h** (`ratio × free-flow speed`), which is more useful than a label.
3. It avoids v1's problem where a rare class ("high") was never predicted at all.

We still report **level accuracy** and **macro-F1** so results stay comparable with v1 and easy to understand.

## 3. Inputs (features)

All features come from **one function**, `build_features()` in `backend/app/ml/features.py`. **Training and live forecasting both call this same function**, so they can never disagree about how an input is computed. This is the most important design rule in the ML code.

| Feature | Meaning | Source | Known in advance? |
|---|---|---|---|
| `hotspot_id` | Which junction (one-hot encoded) | config | ✅ |
| `hour` | Hour of day 0–23 (IST) | slot time | ✅ |
| `minute_of_day` | 0–1439 (IST) | slot time | ✅ |
| `time_sin`, `time_cos` | Time of day on a circle, so 23:30 is "close to" 00:00 | slot time | ✅ |
| `day_of_week` | 0 = Mon … 6 = Sun (IST) | slot time | ✅ |
| `is_weekend` | 1 on Sat/Sun | slot time | ✅ |
| `is_holiday` | 1 on public holidays (India + Gujarat) | `holidays` library | ✅ |
| `special_day_type` | `none` / `festival` / `match` / `procession` / `other` (one-hot) | `special_days.csv` | ✅ |
| `rain_mm` | Rain in that hour | Open-Meteo: **actual** when training, **forecast** when serving | ⚠️ forecast |
| `temperature_c` | Temperature | same | ⚠️ forecast |
| `is_raining` | 1 if `rain_mm ≥ 0.5` | derived | ⚠️ forecast |

**Missing weather:** if no weather row exists within 60 minutes of a slot, use `rain_mm = 0` and `temperature_c = 28.0` (constants in `features.py`).

**Not used, on purpose:**
- `month` / season: we have less than one year of data, so the model can't learn seasons yet.
- `free_flow_speed`: it is almost constant per junction, and `hotspot_id` already captures that.
- Anything measured **at** the time being predicted (current speed, confidence): that would be "cheating" (leakage) for a forecast.

### Code sketch

```python
TIMEZONE = "Asia/Kolkata"
DEFAULT_TEMPERATURE_C = 28.0
CATEGORICAL_FEATURES = ["hotspot_id", "special_day_type"]
NUMERIC_FEATURES = ["hour", "minute_of_day", "time_sin", "time_cos", "day_of_week",
                    "is_weekend", "is_holiday", "rain_mm", "temperature_c", "is_raining"]


def build_features(rows: pd.DataFrame) -> pd.DataFrame:
    """Turn raw rows into model inputs.

    `rows` needs: hotspot_id, slot_time (UTC, timezone-aware), rain_mm, temperature_c.
    Used by BOTH training and live forecasting, so the two always match.
    """
    local_time = rows["slot_time"].dt.tz_convert(TIMEZONE)
    local_date = local_time.dt.date

    features = pd.DataFrame(index=rows.index)
    features["hotspot_id"] = rows["hotspot_id"]
    features["hour"] = local_time.dt.hour
    features["minute_of_day"] = local_time.dt.hour * 60 + local_time.dt.minute

    # Put time on a circle so 23:30 and 00:00 are neighbours.
    angle = 2 * np.pi * features["minute_of_day"] / 1440
    features["time_sin"] = np.sin(angle)
    features["time_cos"] = np.cos(angle)

    features["day_of_week"] = local_time.dt.dayofweek
    features["is_weekend"] = (features["day_of_week"] >= 5).astype(int)
    features["is_holiday"] = local_date.map(days.is_public_holiday).astype(int)
    features["special_day_type"] = local_date.map(days.special_day_type)

    features["rain_mm"] = rows["rain_mm"].fillna(0.0)
    features["temperature_c"] = rows["temperature_c"].fillna(DEFAULT_TEMPERATURE_C)
    features["is_raining"] = (features["rain_mm"] >= 0.5).astype(int)
    return features
```

## 4. The four models

All four are compared on exactly the same data, split the same way.

| Name in code | Model | Idea in one sentence | Why include it |
|---|---|---|---|
| `baseline` | `BaselineModel` (ours, ~30 lines) | "Predict the average ratio we've seen before at this junction, on this type of day, in this time slot." | The bar to beat. If ML can't beat this, ML isn't adding value. |
| `knn` | `KNeighborsRegressor` | "Find the K most similar past slots and average them." | Continues v1's story; simple to explain. |
| `random_forest` | `RandomForestRegressor` | "Many decision trees vote; the average is the answer." | Strong, robust, continues v1's story. |
| `gradient_boosting` | `HistGradientBoostingRegressor` | "Trees built one after another, each fixing the previous ones' mistakes." | Usually the most accurate on table-shaped data like ours. |

### The baseline

- `day_type` = `weekday`, `saturday`, or `sunday_or_holiday`.
- `slot` = `minute_of_day // 30`.

```python
class BaselineModel:
    """Predicts the historical average congestion for the same hotspot, day type and time slot.

    No machine learning, just "what usually happens". Every real model must beat this.
    """

    def fit(self, features: pd.DataFrame, target: pd.Series) -> "BaselineModel":
        keys = self._keys(features)
        self.table = target.groupby([keys["hotspot_id"], keys["day_type"], keys["slot"]]).mean().to_dict()
        self.hotspot_average = target.groupby(keys["hotspot_id"]).mean().to_dict()
        self.overall_average = float(target.mean())
        return self

    def predict(self, features: pd.DataFrame) -> np.ndarray:
        keys = self._keys(features)
        predictions = []
        for hotspot, day_type, slot in zip(keys["hotspot_id"], keys["day_type"], keys["slot"]):
            # Fall back step by step if we have never seen this exact combination.
            value = self.table.get((hotspot, day_type, slot),
                                   self.hotspot_average.get(hotspot, self.overall_average))
            predictions.append(value)
        return np.array(predictions)

    @staticmethod
    def _keys(features: pd.DataFrame) -> pd.DataFrame:
        day_type = np.where((features["day_of_week"] == 6) | (features["is_holiday"] == 1), "sunday_or_holiday",
                   np.where(features["day_of_week"] == 5, "saturday", "weekday"))
        return pd.DataFrame({
            "hotspot_id": features["hotspot_id"].values,
            "day_type": day_type,
            "slot": (features["minute_of_day"] // 30).values,
        }, index=features.index)
```

The baseline is also the **fallback forecast** when no ML model exists yet (needs ≥ 3 days of data).

### The ML models as sklearn Pipelines

Every ML model is a `Pipeline` with two steps:
1. **`prep`** turns categories into one-hot columns and scales the numbers.
2. **`model`** is the regressor.

Because preprocessing lives inside the Pipeline, it is **learned only from training data** and **saved in the same file** as the model. Nothing can be forgotten at serving time.

```python
def make_preprocessor() -> ColumnTransformer:
    """One-hot encode categories, scale numbers (KNN needs scaling; trees don't mind it)."""
    return ColumnTransformer([
        ("categories", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL_FEATURES),
        ("numbers", StandardScaler(), NUMERIC_FEATURES),
    ])


def make_candidates() -> dict:
    """Each entry: (pipeline, small grid of settings to try)."""
    return {
        "knn": (
            Pipeline([("prep", make_preprocessor()), ("model", KNeighborsRegressor())]),
            {"model__n_neighbors": [5, 10, 20, 40], "model__weights": ["uniform", "distance"]},
        ),
        "random_forest": (
            Pipeline([("prep", make_preprocessor()),
                      ("model", RandomForestRegressor(random_state=42, n_jobs=-1))]),
            {"model__n_estimators": [100, 200], "model__max_depth": [12, 20],
             "model__min_samples_leaf": [2, 5]},
        ),
        "gradient_boosting": (
            Pipeline([("prep", make_preprocessor()),
                      ("model", HistGradientBoostingRegressor(random_state=42))]),
            {"model__learning_rate": [0.05, 0.1], "model__max_iter": [200, 400],
             "model__max_leaf_nodes": [15, 31]},
        ),
    }
```

The grids are **small on purpose**: training should take **under 2 minutes** on a laptop or in GitHub Actions.

## 5. Testing honestly: split by time, never randomly

**v1 mistake:** `train_test_split(..., random_state=42)` shuffled rows. With time-series data, the slot at 09:00 ends up in training and 09:30 on the same day ends up in testing. They are nearly identical, so the test score looks better than reality.

**v2 rule:** the **most recent days are the test set**. The model is tested exactly like it is used: on days it has never seen.

```
|—— training days (oldest ~80%) ——|—— test days (newest ~20%, at least 3) ——|
```

```python
def split_by_time(data: pd.DataFrame, test_fraction: float = 0.2) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Oldest days for training, newest days for testing. Never shuffle time-series data."""
    days = sorted(data["local_date"].unique())
    n_test_days = max(3, round(len(days) * test_fraction))
    test_days = set(days[-n_test_days:])
    is_test = data["local_date"].isin(test_days)
    return data[~is_test], data[is_test]
```

**Tuning:** pick settings with `GridSearchCV(..., cv=TimeSeriesSplit(n_splits=3), scoring="neg_mean_absolute_error")` on the **training part only**, with rows sorted by time. `TimeSeriesSplit` always validates on data that comes after what it trained on.

After the test, the champion is **re-fitted on all data** (train + test) before saving, so it learns from the newest days too.

## 6. Metrics

| Metric | What it means | Good is |
|---|---|---|
| `mae_ratio` | Mean absolute error of the ratio. 0.08 = "off by 8% of free-flow speed on average" | Lower |
| `mae_speed_kmph` | Same error in km/h (`error × free-flow speed`), easier for people | Lower |
| `level_accuracy` | % of slots where the predicted **level** equals the real level | Higher |
| `macro_f1` | F1 per level averaged equally. Punishes ignoring rare levels (v1's problem) | Higher |
| `vs_baseline_pct` | `(baseline_mae − model_mae) / baseline_mae × 100` | Higher; must be ≥ 5 |

Also print a **confusion matrix of levels** for the champion. It shows *which* levels get confused (usually neighbours, like normal ↔ high).

## 7. Picking the champion

1. Train all 4 on the training days; evaluate all 4 on the test days.
2. Among `knn`, `random_forest` and `gradient_boosting`, take the one with the **lowest `mae_ratio`**.
3. If it is **at least 5% better than the baseline** (`vs_baseline_pct ≥ 5`), it becomes the champion.
4. Otherwise the **baseline is the champion**. The app says so honestly (`method: "baseline"`).
5. **Phase 7 (weekly retrain):** the test days are the days **since the current champion was trained** (normally the last 7). Neither the old champion nor the new candidates have seen them. The new pick replaces the current champion only if its `mae_ratio` on those **same new test days** is **lower or equal**. So the app never gets worse by accident.

Size rule: the saved file should be **under 50 MB** (Render's free tier has 512 MB RAM). If Random Forest wins but is too big, lower `max_depth` or `n_estimators` and retrain.

## 8. How much data is needed

| Days of data | What the app does |
|---|---|
| 0–2 | No forecasts. "Collecting data: X of 14 days". Live + history work. |
| 3–13 | Forecasts use the **baseline** (labelled "based on X days of history"). |
| 14+ | Train the 4 models (Phase 5). Early metrics are **noisy** because the test set is only 3 days and might contain no weekend. |
| 28+ | Metrics become trustworthy (each weekday appears ≥ 4 times). |

The threshold is `MIN_TRAINING_DAYS=14` in `.env`.

## 9. Model card (saved with every model)

Stored in `model_registry` ([data-model.md §2.4](data-model.md#24-model_registry)) and shown on the `/model` page:

- version, model name, created time;
- training data date range, number of train/test days, rows, hotspots;
- feature list and level thresholds;
- comparison table of all 4 models;
- best hyper-parameters;
- **feature importance** of the champion, using `sklearn.inspection.permutation_importance` on the test set (`n_repeats=5`, scoring = MAE). "How much worse does the model get if we shuffle this input?" This works the same way for every model type;
- library versions (a model saved with one scikit-learn version may not load in another).

## 10. Explaining predictions

The forecast API returns up to 3 short **hints**. They are **simple rules on the inputs**, not a peek inside the model, and the UI calls them "Things that affect this forecast":

| Rule | Hint text (example) |
|---|---|
| Any slot that day has `rain_mm ≥ 0.5` | "Rain expected 17:00–19:00 — roads usually slow down in rain." |
| `is_holiday` | "Public holiday (Republic Day) — traffic is usually lighter." |
| `special_day_type ≠ none` | "Special day: Navratri — evenings are usually busier." |
| Worst 2-hour window in the forecast | "Busiest expected time at this junction: 18:00–20:00." |

For *global* explanation ("what does the model rely on most?"), the `/model` page shows the permutation feature importance.

## 11. Known limitations (say these openly)

1. **Point, not route:** each hotspot is one road segment in one direction. A junction has many approaches.
2. **TomTom's view of traffic:** speeds come from probe vehicles. At night, `confidence` can be low and values lean on TomTom's historical model.
3. **Weather forecasts can be wrong:** training uses actual weather, serving uses forecast weather (called "train/serve skew"). Tracked accuracy (Phase 7) shows the real effect.
4. **No seasonality yet:** with less than a year of data, monsoon vs winter differences are not learned.
5. **Unknown events:** accidents, VIP movements, sudden road work. Nothing in our inputs knows about them.
6. **Short history:** early metrics are noisy; they improve as data grows.

## 12. ML "don'ts" checklist

- ❌ Don't shuffle rows when splitting. Split by date.
- ❌ Don't fit the scaler/encoder on all data. Keep them inside the Pipeline.
- ❌ Don't use the current speed, or anything measured at prediction time, as a forecast feature.
- ❌ Don't compute features differently in training and serving. Always call `build_features()`.
- ❌ Don't report a model's accuracy without the baseline's accuracy next to it.
- ❌ Don't show test accuracy as "confidence" in a single prediction (v1 did this).
