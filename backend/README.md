# The backend, and where to start reading

One Python program (FastAPI) with three jobs: **collect** traffic, **learn** from it, and **serve** it to the website. How to install and run it is in the [main README](../README.md).

## The idea in five steps

1. **Collect.** Every 30 minutes a scheduled job downloads TomTom's traffic map tiles and works out one number per junction: the *congestion ratio*, the time a drive takes on empty roads divided by the time it takes now. 1.0 is an empty road, 0.5 means twice as long.
2. **Learn.** About once a week four models are trained: a plain average (the baseline), KNN, Random Forest and Gradient Boosting. They are tested on days they have never seen.
3. **Choose.** A machine learning model is used only if its error is at least 5% lower than the baseline's *and* it won more than half of the test windows. Otherwise the baseline makes the forecasts.
4. **Serve.** The API reads MongoDB and asks the chosen model for the 48 half hours of a day.
5. **Check.** Just after midnight the forecasts for the new day are saved. The next night they are compared with what really happened.

## Read these ten files, in this order

| # | File | What it answers |
|---|---|---|
| 1 | [app/levels.py](app/levels.py) | What do Free flow, Moderate, Slow and Jammed mean? |
| 2 | [app/services/flow_tiles.py](app/services/flow_tiles.py) | How do roads become one number? (`travel_time_ratio`; the rest is map geometry) |
| 3 | [app/services/tile_collector.py](app/services/tile_collector.py) | What happens in one collection run? |
| 4 | [app/ml/features.py](app/ml/features.py) | What does a model get to know? |
| 5 | [app/ml/baseline.py](app/ml/baseline.py) | What must machine learning beat? |
| 6 | [app/ml/splits.py](app/ml/splits.py) | How do we test without cheating? |
| 7 | [app/ml/train.py](app/ml/train.py) | How are the four models compared? (`train_and_compare`) |
| 8 | [app/ml/champion.py](app/ml/champion.py) | Which model wins? (`clearly_beats_baseline`) |
| 9 | [app/services/predictor.py](app/services/predictor.py) | How is a forecast made? (`forecast_day`) |
| 10 | [app/services/accuracy.py](app/services/accuracy.py) | Were we right? |

Every file starts with what it does, who calls it and why it exists.

## Who may call whom

```text
routers/    read the request, check it, return JSON. No logic.
   |
services/   the logic: collecting, forecasting, planning, scoring.
   |
ml/         inputs, models, testing, choosing. Knows nothing about the web.
   |
db.py       the only place that connects to MongoDB.
```

`scripts/` are the commands that GitHub Actions (or you) run; they call `services/` and `ml/`.

## The database

| Collection | One document is | Protected by |
|---|---|---|
| `tile_readings` | one junction in one half hour | unique index on junction + half hour, so nothing is saved twice |
| `weather` | the city's weather in one half hour | unique index on the half hour |
| `model_registry`, `models.*` | a trained model's report, and its file (GridFS) | unique version |
| `forecast_snapshots` | one saved forecast | deleted after 180 days |
| `forecast_scores` | the accuracy of one day | one per day |
| `collection_runs`, `tile_runs` | the log of one run | deleted after 90 days |
| `readings` | the first way of measuring, switched off (`point_collector.py`) | |

All times are stored in UTC and converted to Indian time only for the models and for display.
