# Decisions Log

A short record of **why** the big decisions were made, so anyone (including future you, or an examiner) can understand the reasoning. Add a new entry whenever a decision changes. Don't edit old entries; mark them "Replaced by D-xx" instead.

Format: **Status · Context → Decision → Consequences**

---

## D-01: One Python backend (FastAPI)

**Status:** Accepted (Dec 2026, team decision)

**Context:** v1 ran 3 servers in 3 languages (Next.js, Express, Flask). The Express server mostly forwarded requests to Flask. That meant more to deploy, more to explain, and two free-tier servers that both "fall asleep".

**Decision:** One FastAPI app holds the API, the collector code and the ML code. Express and Flask are retired (parked in `trafficflow-v1/` during Phase 0, then deleted).

**Consequences:** One language for backend + ML. One deployment, which fits Render's 750 free hours/month. No internal HTTP hop. Automatic Swagger docs. The team needs to be comfortable with Python for all backend work.

## D-02: Ahmedabad first, hotspots in a config file

**Status:** Accepted (team decision)

**Context:** Live data depends on location; the team is in Ahmedabad.

**Decision:** Start with about 10 Ahmedabad junctions listed in `backend/data/hotspots.json`. City name, coordinates and timezone come from `.env`.

**Consequences:** Adding or changing junctions is a config change, not a code change. A second city would need a `city` field on hotspots (Phase 9).

## D-03: TomTom as the live traffic source

**Status:** ⏳ **Accepted, pending the terms check in Phase 1**

**Context:** No open, real-time traffic feed exists for Ahmedabad. TomTom's Traffic Flow Segment Data API covers Indian cities and has a free tier. Google Maps' terms forbid storing results for this kind of use. We could not confirm from TomTom's current terms whether storing readings and training on them is allowed. One secondhand report mentions a clause against caching results to serve several users.

**Decision:** Use TomTom through a small provider module (`services/tomtom.py` with `fetch_flow(lat, lon)`). Phase 1 includes a compliance gate: read the terms, email TomTom if unclear, record the answer below. Raw data is never redistributed; attribution is always shown.

**Consequences:** If the answer is "not allowed", only the provider module changes, but the project must pause before Phase 2 until a new source is found.

**Terms check result:** _(fill in during Phase 1: date, what the terms say / what TomTom replied, link or email reference)_

## D-04: Open-Meteo for weather; `holidays` + our own special-days file

**Status:** Accepted

**Context:** Rain and festivals change Ahmedabad traffic a lot (monsoon, Navratri, Uttarayan, Rath Yatra, stadium matches).

**Decision:** Open-Meteo (free, no key, CC BY 4.0) for current and forecast weather. The `holidays` library (India + Gujarat) for public holidays. A hand-maintained `special_days.csv` for local events.

**Consequences:** One weather point represents the whole city. Someone must update `special_days.csv` when event dates are announced.

## D-05: Users never trigger TomTom requests

**Status:** Accepted

**Context:** The free quota is limited. If every page view called TomTom, a few users could use it up.

**Decision:** Only the scheduled collector calls TomTom: 10 hotspots × 48 runs = **480 requests/day**. The API serves the stored readings.

**Consequences:** "Live" means "at most ~30 minutes old" (shown as "updated X min ago"). Quota usage is fixed and predictable.

## D-06: MongoDB Atlas with plain pymongo; UTC everywhere

**Status:** Accepted

**Context:** The team knows MongoDB from v1. The data is small (~250 MB/year at most).

**Decision:** Keep MongoDB on the Atlas free M0 cluster. Use sync `pymongo` (documents are plain dicts; no ORM). Store all times in UTC, convert to IST only for features and display.

**Consequences:** Simple code. Time-zone bugs are avoided by one clear rule. Analytics are done in pandas, not in complex Mongo aggregations.

## D-07: Predict the congestion ratio (regression), then map to 4 levels

**Status:** Accepted

**Context:** v1 classified 4 labels and never predicted the "high" class.

**Decision:** Predict `current_speed / free_flow_speed` as a number, then convert to Low/Normal/High/Heavy with thresholds in `levels.py`.

**Consequences:** Can show predicted km/h. Near-misses count as near-misses. Still reports level accuracy and macro-F1 for comparison with v1.

## D-08: Honest evaluation: time-based split + baseline + champion rule

**Status:** Accepted

**Context:** v1 used a random split, which overstates accuracy on time-series data, and had no baseline to compare against.

**Decision:** Test on the newest ~20% of days (at least 3). Tune with `TimeSeriesSplit`. Always compare with a historical-average baseline. An ML model becomes champion only if it beats the baseline by ≥5% MAE; otherwise the baseline is served.

**Consequences:** Numbers may look **lower** than v1's, but they are real. The app can honestly say "ML improves on simple averages by X%".

## D-09: Four models: Baseline, KNN, Random Forest, Gradient Boosting

**Status:** Accepted (team decision)

**Context:** v1's identity was "KNN vs Random Forest". Gradient boosting is usually strongest on tabular data.

**Decision:** Train and compare all four. The champion is picked automatically (D-08).

**Consequences:** Keeps continuity with v1. Training stays under ~2 minutes thanks to small grids.

## D-10: Store models in MongoDB GridFS

**Status:** Accepted

**Context:** Render's free tier has no persistent disk; files written there disappear on redeploy. Committing model files to git every week bloats the repo.

**Decision:** Save the joblib file in GridFS (bucket `models`) and its model card in `model_registry`. The API loads the champion at startup and on `POST /api/admin/reload-model`.

**Consequences:** Training can run anywhere (laptop or GitHub Actions). Keep only the last 8 versions to save space.

## D-11: Scheduling with GitHub Actions

**Status:** Accepted

**Context:** The collector must run every 30 minutes, 24/7, for free. Render's free web services sleep when idle.

**Decision:** GitHub Actions cron jobs: `collect.yml` (every 30 min), `daily.yml` (00:15 IST), `train.yml` (weekly). They require a **public repository**: free scheduled workflows are reliable there, while for private repos minutes are limited and some reports say schedules may not run on the free plan. **Fallback:** cron-job.org calls `POST /api/admin/collect` every 30 min.

**Consequences:** Raw data never goes into the repo (only into Atlas), so a public repo is fine. GitHub may delay scheduled runs by several minutes, which is why we store both `slot_time` and `fetched_at`. GitHub disables schedules in public repos after 60 days without repo activity, so commit something at least every ~2 months, or re-enable the workflow.

## D-12: Hosting on Vercel + Render + Atlas

**Status:** Accepted

**Decision:** Website on Vercel (Hobby), backend on Render (free web service), DB on Atlas M0. cron-job.org pings `/api/health` every 10 min to keep Render awake.

**Consequences:** All free. The first request after a sleep may still be slow if the pinger fails. Render free has 512 MB RAM, so models stay under 50 MB.

## D-13: Simplicity rules for code

**Status:** Accepted

**Decision:** Sync code, small files, docstrings everywhere, one shared `build_features()`, layers routers → services → db. See [code-style-guide.md](code-style-guide.md).

**Consequences:** Slightly more files, but each one is short and explainable.

## D-14: Retire the v1 dataset and prediction-history feature

**Status:** Accepted

**Context:** `ml/dataset.csv` is not Ahmedabad data and is not live. The "Recent Predictions" table stored what users clicked, which has little value, and its DELETE endpoint had no auth.

**Decision:** Don't use the v1 dataset for training. Replace prediction history with **tracked forecast accuracy** (Phase 7).

**Consequences:** No ML until ≥14 days of real data exist. The app is honest about that in the UI.
