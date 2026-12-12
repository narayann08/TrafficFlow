# Glossary

> Plain-language meanings of the words used across these docs. If a term confuses you in a viva, this is the one-line answer.

## Traffic and data

| Term | Meaning |
|---|---|
| **Hotspot** | One junction or road point we watch (e.g. Paldi Cross Roads). Defined in `backend/data/hotspots.json`. |
| **Segment** | The piece of road TomTom matches to a hotspot's point. Speeds are for that segment. |
| **FRC (Functional Road Class)** | TomTom's road importance level: FRC0 = motorway … FRC6+ = small local roads. We prefer FRC0–3 (main roads). |
| **Current speed** | The average speed TomTom measures on the segment right now (km/h). |
| **Free-flow speed** | The speed on that segment when there's no traffic (TomTom's estimate). |
| **Congestion ratio** | `current speed ÷ free-flow speed`, clipped to 0–1. 1.0 = empty road, 0.3 = very slow. **This is what the model predicts.** |
| **Level** | The ratio turned into a word: **low** (≥ 0.80), **normal** (0.60–0.79), **high** (0.40–0.59), **heavy** (< 0.40 or road closed). Defined in `app/levels.py`. |
| **Confidence (TomTom)** | TomTom's 0–1 measure of how much live data was behind a reading. Low confidence = more guessing from history. **Not** our model's confidence. |
| **Slot** | A 30-minute time block. Every reading is rounded down to its slot start (09:47 → 09:30). |
| **Reading** | One stored measurement: one hotspot, one slot. |
| **Collector** | The script that fetches TomTom + Open-Meteo data every 30 minutes and saves readings. |
| **Fill rate** | Share of expected slots that actually have a reading. Target ≥ 95%. |
| **Stale** | The newest reading is older than it should be (collector stopped or delayed). The site shows this honestly. |
| **UTC / IST** | UTC = world reference time, used for storage. IST = India time (UTC+5:30), used for features and display. |
| **Special day** | A local event that changes traffic but isn't a public holiday (Uttarayan, Navratri, Rath Yatra, a big match). Kept in `special_days.csv`. |
| **Quota** | How many API calls the free plan allows (per day or month). Our design keeps TomTom calls fixed: hotspots × runs per day. |

## Machine learning

| Term | Meaning |
|---|---|
| **Feature** | One input the model uses (hour, day of week, is holiday, rain…). Built only by `build_features()`. |
| **Target** | What the model learns to predict: the congestion ratio. |
| **Regression** | Predicting a number (the ratio) instead of a category. We turn the number into a level afterwards. |
| **Training set / test set** | Data the model learns from / data held back to check it. Ours are split **by date**: the newest days are the test. |
| **Time-based split** | Testing on days that come *after* the training days, like real use. A random split would leak the future into training. |
| **Data leakage** | When information the model wouldn't have in real life sneaks into training, making scores look better than reality. |
| **Baseline** | The simplest sensible prediction: the average ratio for that hotspot, day type and time slot. ML must beat it to be worth using. |
| **KNN (k-nearest neighbours)** | Predicts by averaging the k most similar past situations. Needs scaled inputs. |
| **Random Forest** | Many decision trees, each trained on a random sample; their answers are averaged. |
| **Gradient Boosting** | Trees built one after another, each fixing the previous ones' mistakes. Often the most accurate on table data. |
| **Pipeline** | A scikit-learn object that chains preprocessing (one-hot, scaling) and the model, so training and serving do exactly the same steps. |
| **One-hot encoding** | Turning a category (hotspot id) into 0/1 columns, one per value. |
| **Scaling (StandardScaler)** | Rescaling numbers to similar ranges so no feature dominates just by size (important for KNN). |
| **Hyperparameters** | Model settings chosen before training (e.g. number of trees). We try a few with a small grid search. |
| **Grid search** | Trying every combination of a few hyperparameter values and keeping the best. |
| **TimeSeriesSplit** | A cross-validation method that always validates on later data than it trained on. Used for tuning. |
| **MAE (mean absolute error)** | The average size of the mistake. MAE 0.08 on the ratio = "off by 8% of free-flow speed on average". Lower is better. |
| **Level accuracy** | Share of slots where the predicted level equals the real level. |
| **Precision / recall** | For one level: of the slots we *called* heavy, how many were heavy (precision); of the slots that *were* heavy, how many we caught (recall). |
| **F1 / macro-F1** | F1 combines precision and recall. Macro-F1 averages it over all 4 levels equally, so ignoring a rare level is punished. |
| **Confusion matrix** | A table of real level vs predicted level, showing which levels get mixed up. |
| **vs baseline %** | How much lower the model's MAE is than the baseline's. Must be ≥ 5% for the model to be used. |
| **Champion** | The model currently served by the app: the best one that beat the baseline (or the baseline itself). |
| **Promotion** | Replacing the champion with a newly trained model, only if it's at least as accurate on the same new days. |
| **Model card** | The record saved with each model: data used, scores, settings, features, versions. Shown on `/model`. |
| **Permutation importance** | How much the score drops when one feature's values are shuffled. A big drop means an important feature. |
| **Snapshot** | A forecast saved before the day happens, so it can be checked afterwards. |
| **Tracked accuracy** | Accuracy measured every day on real outcomes (snapshots vs readings), not just once on a test set. |
| **Nowcast** | A very short-term forecast (next 1–2 hours) that also uses the latest readings. A Phase 9 idea. |
| **Drift** | When real-world patterns change and an old model slowly gets worse. |

## Software and infrastructure

| Term | Meaning |
|---|---|
| **API** | The set of URLs our backend answers (e.g. `/api/traffic/live`), returning JSON. |
| **Endpoint** | One of those URLs. |
| **REST** | The simple style of API we use: plain URLs + HTTP methods (GET to read, POST to act). |
| **JSON** | The text format for data sent between backend and frontend. |
| **FastAPI** | The Python web framework of our backend. Creates the `/docs` page automatically. |
| **Pydantic** | Validates request parameters and response shapes in FastAPI. |
| **MongoDB / Atlas** | Our database (stores documents like JSON). Atlas is the hosted version; M0 is the free tier. |
| **Collection** | A MongoDB "table" (e.g. `readings`). |
| **Index** | A lookup structure that makes queries fast. A **unique index** also blocks duplicates. A **TTL index** deletes old documents automatically. |
| **Upsert** | "Update if it exists, insert if it doesn't". Makes the collector safe to re-run. |
| **Idempotent** | Running something twice has the same effect as once. |
| **GridFS** | MongoDB's way of storing big files (our trained models) in chunks. |
| **Environment variable** | A setting given to a program from outside (e.g. `MONGODB_URI`), so secrets aren't in code. |
| **`.env` file** | A local file of environment variables. **Never committed to git.** |
| **API key** | A secret string that identifies us to TomTom. Treat it like a password. |
| **Admin token** | Our own secret that protects the admin endpoints (`X-Admin-Token` header). |
| **CORS** | Browser rule: a website may call our API only if the API allows that website's address (`CORS_ORIGINS`). |
| **Cron** | A schedule written like `*/30 * * * *` (every 30 minutes). GitHub cron times are in UTC. |
| **GitHub Actions / workflow** | GitHub's free automation: our collector, daily check, weekly retrain and CI run there. |
| **CI (continuous integration)** | Automatic tests and checks on every push or pull request. |
| **Render** | Hosts our backend (free tier sleeps when idle). |
| **Vercel** | Hosts our Next.js frontend. |
| **Cold start** | The delay while a sleeping free server wakes up (up to ~1 minute). |
| **Keep-warm** | Pinging the server every 10 minutes so it doesn't fall asleep. |
| **Next.js** | The React framework of our frontend (pages, routing, building). |
| **SWR** | A React library that fetches data, caches it and refreshes it on a timer. |
| **Leaflet / react-leaflet** | The map library (OpenStreetMap tiles + our coloured circles). |
| **Recharts** | The chart library (history line, forecast, accuracy). |
| **shadcn/ui** | Ready-made, copy-in UI components (cards, buttons, selects) built on Tailwind. |
| **Mock (mongomock)** | A fake database used in tests so they don't need the internet. |
| **Coverage** | The share of code lines run by the tests. Target ≥ 70% of `backend/app/`. |
