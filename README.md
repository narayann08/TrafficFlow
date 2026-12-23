# TrafficFlow: live traffic and forecasts for Ahmedabad

TrafficFlow tracks real-time congestion across **40 busy Ahmedabad junctions** every 30 minutes, compares current conditions against each junction's typical week, forecasts the next 7 days, and grades its own forecast accuracy against real readings every night.

Every number on the website comes from a real reading, or is labelled as a forecast. Nothing is simulated.

![The home page: Ahmedabad drawn at this hour with the city's state as the headline, above the live map and the list of junctions](.github/images/home.jpg)

| A junction | Planning a trip |
|---|---|
| ![The junction page: the name in English and Gujarati on a road sign, the reading against the usual, and a map](.github/images/junction.jpg) | ![The planner: three junctions on the left, the best half hour to leave on a road sign on the right](.github/images/plan.jpg) |

*The figures in these pictures are made up, because TomTom's readings may not be published here. The website itself shows real ones.*

---

## Features

- **Live city view (`/`):** Interactive Leaflet map + ranked junction list you can search in English or Gujarati, live weather, starred commute junctions stored locally on your device, and today's city-wide traffic curve against a usual day for the same weekday.
- **Junction detail (`/hotspots/[id]`):** Live congestion vs. usual for this weekday and hour, 250 m measured-roads map, slowest-quarter road metric, 24-hour and 7-day history charts, 7-day forecast chart with busiest window and contextual hints, and a 7×24 typical-week heatmap.
- **Trip planner (`/plan`):** Pick up to 3 junctions in route order (or fill them in from start/end areas), choose a day (today + 6 days) and departure window, and get the freest half hour to leave, with the trip's time in minutes for two or three junctions. Each junction is counted when you would reach it, and a jammed one weighs as much as the time it costs. Plans have links you can share.
- **How it works & tracked accuracy (`/model`):** Live data collection counts, walk-forward comparison across four models (Baseline, KNN, Random Forest, Gradient Boosting), what the forecast relies on most, how often each level was predicted right, and nightly "Were we right?" accuracy tracking.

---

## Architecture

```mermaid
flowchart LR
    subgraph Actions["GitHub Actions (Scheduled)"]
        C["collect.yml<br/>every 30 min + nightly scoring"]
        T["train.yml<br/>checks nightly, retrains weekly"]
    end

    TT["TomTom<br/>Traffic Tiles"]
    OM["Open-Meteo<br/>Weather"]
    DB[("MongoDB Atlas<br/>readings, weather, models, scores")]
    API["FastAPI Backend<br/>REST API + Predictor"]
    WEB["Next.js 16 Frontend<br/>Leaflet + Recharts + SWR"]

    C --> TT
    C --> OM
    C --> DB
    T --> DB
    T -->|POST /api/admin/reload-model| API
    API --> DB
    API -->|hourly forecast| OM
    WEB -->|JSON| API
```

**Quota rule:** Website visitors never trigger TomTom collector requests. Only the scheduled collector polls TomTom; the API serves stored readings and cached forecasts from MongoDB.

---

## How Congestion & Forecasts Work

New to the code? [backend/README.md](backend/README.md) says how the backend works and which ten files to read first.

- **Congestion ratio:** Harmonic travel-time ratio across all open main roads within 250 m of each junction (`empty-road travel time / current travel time`). `100%` is free flow; `50%` means the drive takes twice as long.
- **Levels (single source of truth in `backend/app/levels.py` & `frontend/lib/levels.ts`):**
  - **Free flow (`low`):** ≥ 80%
  - **Moderate (`normal`):** 60% – 79%
  - **Slow (`high`):** 40% – 59%
  - **Jammed (`heavy`):** < 40%
- **Honest ML gate:** Four models (`Baseline`, `KNN`, `Random Forest`, `HistGradientBoostingRegressor` with L1 loss and native categoricals) are tuned with date-grouped expanding CV and evaluated across walk-forward unseen test windows. An ML model only becomes champion if it beats the historical-average baseline by **≥ 5% MAE** on average **and** wins more than half of the test windows. Whenever none does, the forecast is the historical average itself (`method: "baseline"`), worked out again every day from the last 4 weeks. Automatic training needs at least 14 full days of readings, and then runs about once a week.
- **Trip times:** The road distance between two junctions (OpenStreetMap, measured with OSRM) at 30.6 km/h, slowed by the forecast at both ends at the time you pass them. 30.6 km/h is Ahmedabad's empty-road speed, worked out from the rush-hour figures in TomTom's Traffic Index for 2025. They are estimates by car, from the first junction to the last.
- **Tracked accuracy:** Forecasts for every junction are snapshotted once per IST day and scored the next day against collected readings (`forecast_scores`), shown publicly on `/model`.

---

## Accuracy

First comparison, 23 December 2026: 9 full days of readings, 40 junctions, 17,680 half hours. Each model was tested on the newest 5 days, one day at a time, having learned only from the days before.

| Model | Average error | Level right | Error vs baseline | Days it beat the baseline |
|---|---|---|---|---|
| **Baseline (historical average), in use** | **4.7 points** | **83%** | | |
| Gradient Boosting | 4.6 points | 82% | 2% lower | 3 of 5 |
| Random Forest | 5.5 points | 79% | 17% higher | 0 of 5 |
| KNN | 6.9 points | 77% | 47% higher | 0 of 5 |

What this means:

- **No machine learning model is in use yet.** Gradient Boosting was 2% better than the average, short of the 5% the rule asks for. The models are compared again about once a week, with more days to learn from.
- **An average error of 4.7 points** means a forecast of 80% was typically off by about 5, so the real figure was often between 75% and 85%.
- **83% is flattered by empty nights.** In the rush hours (8 to 11 am and 5 to 9 pm) the forecasts of 20 to 22 December had the right level 75% of the time.
- **Bad traffic is the weak spot.** Free flow was predicted right 90% of the time, Moderate 73%, Slow 44%, and Jammed never (0 of 51 half hours). Nine days hold too few jams to learn from.

The current figures are always on the website's "How it works" page.

---

## Quick Start (Local Development)

### Prerequisites
- Python **3.12**
- Node.js **22+**
- A MongoDB Atlas cluster (or local MongoDB instance)

### 1. Backend (`http://localhost:8000`)

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend/.env with MONGODB_URI, MONGODB_DB=trafficflow_dev, TOMTOM_API_KEY and a long random ADMIN_TOKEN
uvicorn app.main:app --reload --port 8000
```

Verify: open `http://localhost:8000/api/health` and interactive Swagger docs at `http://localhost:8000/docs`. If health says `down` or `unreachable`, check `MONGODB_URI` in `backend/.env`.

A new database is empty, so the website says "No readings yet". Save the first readings with `python -m scripts.collect_once`, and run it again whenever you want new ones. Forecasts begin after 3 days of readings.

Run backend checks (no database or API secrets required):

```powershell
cd backend
ruff check .
pytest --cov
```

### 2. Frontend (`http://localhost:3000`)

```powershell
cd frontend
npm ci
Copy-Item .env.local.example .env.local
npm run dev
```

In local development, `frontend/next.config.mjs` proxies `/api/*` to `http://localhost:8000` automatically when `NEXT_PUBLIC_API_URL` is left unset.

Run frontend checks:

```powershell
cd frontend
npm run lint
npx tsc --noEmit
npm test
npm run test:pages   # builds the site, then tests it in your installed Chrome with made-up data
```

### 3. Manual Data & ML Scripts (from `backend/`)

| Task | Command |
|---|---|
| Check TomTom, Open-Meteo & holidays | `python -m scripts.check_apis` |
| Run one collection slot | `python -m scripts.collect_once` |
| Data completeness & staleness report | `python -m scripts.data_report --days 7` |
| Compare all 4 ML models (read-only; `--force`: also with under 14 days) | `python -m scripts.train_models --dry-run --force` |
| Train & save champion (weekly rule) | `python -m scripts.train_models --weekly` |
| Snapshot today & score yesterday | `python -m scripts.daily_forecasts` |
| Measure the road distances again, after changing the junctions | `python -m scripts.road_distances --write` |
| Back up the whole database (private folder) | `python -m scripts.backup` |
| List or roll back model versions | `python -m scripts.set_champion --list` |

Scripts that change data stop when `MONGODB_DB` is the live database (`trafficflow`). Add `--production` if you mean it.

---

## Project Structure

```text
TrafficFlow/
├── backend/
│   ├── app/
│   │   ├── main.py, config.py, db.py, errors.py, levels.py, hotspots.py, protection.py, schemas.py, timeutil.py
│   │   ├── routers/        # health, hotspots, traffic, forecast, model, admin
│   │   ├── services/       # collect: collector, tile_collector, flow_tiles, weather
│   │   │                   # show: traffic_data, city_day, days
│   │   │                   # forecast: predictor, hints, slow_times, trips, accuracy
│   │   └── ml/             # dataset, features, baseline, models, splits, train, evaluate,
│   │                       # champion, model_store
│   ├── data/               # tile_junctions.json (40 junctions), road_distances.json, special_days.csv,
│   │                       # hotspots.json (10 for comparing methods)
│   ├── scripts/            # CLI entry points for GitHub Actions & maintenance
│   ├── tests/              # pytest suite (mongomock + fixtures, zero external calls)
│   ├── README.md           # how the backend works and which files to read first
│   ├── pyproject.toml
│   └── requirements.txt
├── frontend/
│   ├── app/                # Next.js App Router: /, /hotspots/[id], /plan, /model, error/404/SEO/PWA
│   ├── components/         # home, map, charts, forecast, plan, model, traffic, layout, brand, states, ui
│   ├── hooks/              # SWR data hooks, IST clock hooks, localStorage state
│   ├── lib/                # typed API client, levels, IST formatting, search, route heuristics
│   └── tests/              # unit tests, and page tests in Chrome
├── .github/workflows/      # ci.yml, collect.yml, train.yml
├── render.yaml             # Render backend deployment blueprint
├── LICENSE
└── README.md
```

---

## Deployment Checklist

1. **Backend (Render):** Import this repo with `render.yaml` (or create a Python Web Service rooted at `backend`, region Singapore, health check `/api/health`). Set `MONGODB_URI`, `MONGODB_DB=trafficflow`, `ADMIN_TOKEN`, and `CORS_ORIGINS=http://localhost:3000,https://<your-app>.vercel.app`.
2. **Frontend (Vercel):** Import this repo with Root Directory `frontend`. Set `NEXT_PUBLIC_API_URL=https://<your-api>.onrender.com` (and optionally a domain-restricted `NEXT_PUBLIC_TOMTOM_MAP_KEY` for live road overlays).
3. **GitHub Secrets (Actions):** Set `MONGODB_URI`, `MONGODB_DB`, `TOMTOM_API_KEY`, `BACKEND_URL`, and `ADMIN_TOKEN` so `collect.yml` and `train.yml` run and reload the live API automatically.
4. **Keep-warm & Collector trigger (`cron-job.org`):**
   - `GET https://<your-api>.onrender.com/api/health` every 10 minutes (keeps free Render awake + uptime alert).
   - `POST` GitHub `workflow_dispatch` on `collect.yml` at `:07` and `:37` UTC.

---

## Data Sources, Attributions & Limitations

- **Traffic data:** © [TomTom](https://www.tomtom.com). Raw readings are stored privately for non-commercial evaluation/training and are never redistributed or committed to git. *(Before public or commercial operation, obtain written permission under TomTom's Terms or swap the provider in `backend/app/services/tomtom.py` / `flow_tiles.py`.)*
- **Weather:** Weather data by [Open-Meteo.com](https://open-meteo.com) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
- **Base map and road distances:** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL). The distances were measured with [OSRM](https://project-osrm.org); `backend/data/road_distances.json` is under the ODbL, not this repo's MIT License.
- **Disclaimer:** Forecasts are statistical estimates based on historical patterns, holidays, and weather forecasts. Accidents, sudden roadworks, and unscheduled events cannot be predicted. **Do not use this app while driving.**

---

## License

Source code is licensed under the [MIT License](LICENSE). Third-party data is excluded.
