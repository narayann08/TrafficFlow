# Architecture

## 1. The big picture

TrafficFlow v2 has **two apps** (a website and one Python backend), **one database**, and **scheduled jobs** that run on GitHub Actions.

```mermaid
flowchart LR
    subgraph Scheduler["GitHub Actions (scheduled jobs)"]
        C["collect.yml<br/>every 30 min"]
        D["daily.yml<br/>00:15 IST"]
        T["train.yml<br/>weekly"]
    end

    subgraph External["External data"]
        TT["TomTom<br/>Traffic Flow API"]
        OM["Open-Meteo<br/>Weather API"]
    end

    DB[("MongoDB Atlas<br/>readings, weather,<br/>models, scores")]

    subgraph Backend["Python backend (FastAPI on Render)"]
        API["REST API<br/>/api/..."]
        PRED["Predictor<br/>(loaded champion model)"]
    end

    WEB["Next.js website<br/>(Vercel)"]
    USER(("User"))

    C -->|"1 request per hotspot"| TT
    C -->|"1 request per run"| OM
    C -->|"save readings"| DB
    D -->|"save today's forecasts,<br/>score yesterday's"| DB
    T -->|"train 4 models,<br/>save champion"| DB
    T -->|"POST /api/admin/reload-model"| API
    API --> DB
    API --> PRED
    PRED -->|"weather forecast<br/>(cached 1 h)"| OM
    WEB -->|"HTTPS JSON"| API
    USER --> WEB
```

**The key rule:** a user visiting the website **never** triggers a TomTom request. Only the collector calls TomTom, so our API usage is fixed and predictable (see [data-sources.md §6](data-sources.md#6-request-budget)). Users read what is already stored in MongoDB.

## 2. The four data flows

| # | Flow | Steps | Runs |
|---|---|---|---|
| 1 | **Collect** | GitHub Actions → `scripts/collect_once.py` → for each hotspot ask TomTom → ask Open-Meteo once → save to `readings` + `weather` → log in `collection_runs` | Every 30 min |
| 2 | **Train** | `scripts/train_models.py` → load readings + weather → build features → train Baseline, KNN, RF, Gradient Boosting → compare on the most recent days → save champion to GridFS + `model_registry` → tell the API to reload | Weekly (and manually) |
| 3 | **Serve** | Browser → `GET /api/...` → backend reads MongoDB and/or runs the loaded model → JSON → charts | On every page view |
| 4 | **Track** | `scripts/snapshot_forecasts.py` saves today's forecasts; next night `scripts/score_forecasts.py` compares them to what really happened → `forecast_scores` | Daily |

### Collection run (sequence)

```mermaid
sequenceDiagram
    participant GH as GitHub Actions
    participant S as collect_once.py
    participant TT as TomTom
    participant OM as Open-Meteo
    participant DB as MongoDB
    GH->>S: run (every 30 min)
    loop each active hotspot
        S->>TT: flowSegmentData(lat, lon)
        TT-->>S: currentSpeed, freeFlowSpeed, ...
        S->>DB: upsert readings (hotspot_id + slot_time)
    end
    S->>OM: current weather for city centre
    OM-->>S: temperature, rain, ...
    S->>DB: upsert weather (slot_time)
    S->>DB: insert collection_runs summary
    S-->>GH: exit 0 (or 1 if every hotspot failed)
```

### User opens a hotspot page (sequence)

```mermaid
sequenceDiagram
    participant B as Browser
    participant API as FastAPI
    participant DB as MongoDB
    participant M as Champion model
    B->>API: GET /api/hotspots/paldi-cross-roads
    API->>DB: latest reading
    API-->>B: live status
    B->>API: GET /api/forecast/paldi-cross-roads?date=2027-01-21
    API->>M: predict 48 slots (features: time, day, holiday, weather forecast)
    M-->>API: congestion ratios
    API-->>B: slots with levels + hints
```

## 3. Folder layout (target, after Phase 8)

```
TrafficFlow/
├── backend/                         # ONE Python app: API + collector + ML
│   ├── app/
│   │   ├── main.py                  # creates the FastAPI app, adds routers + CORS
│   │   ├── config.py                # reads settings from .env
│   │   ├── db.py                    # MongoDB connection + collection names + indexes
│   │   ├── levels.py                # congestion ratio → Low/Normal/High/Heavy
│   │   ├── hotspots.py              # loads data/hotspots.json
│   │   ├── schemas.py               # Pydantic response shapes
│   │   ├── errors.py                # standard error responses
│   │   ├── routers/                 # one file per URL group
│   │   │   ├── health.py  hotspots.py  traffic.py  forecast.py  model.py  admin.py
│   │   ├── services/                # talking to the outside world + business logic
│   │   │   ├── tomtom.py            # TomTom traffic "provider"
│   │   │   ├── weather.py           # Open-Meteo
│   │   │   ├── days.py              # holidays + special days ("is this date special?")
│   │   │   ├── collector.py         # one collection run
│   │   │   ├── traffic_data.py      # latest status, history, weekly pattern queries
│   │   │   ├── accuracy.py          # tracked accuracy for /api/model/accuracy (Phase 7)
│   │   │   └── predictor.py         # loads champion, makes forecasts
│   │   └── ml/
│   │       ├── dataset.py           # MongoDB → pandas DataFrame
│   │       ├── features.py          # build_features(): SHARED by training and serving
│   │       ├── baseline.py          # the "historical average" model
│   │       ├── train.py             # trains + compares the 4 models
│   │       ├── evaluate.py          # metrics helpers
│   │       └── model_store.py       # save/load models in MongoDB GridFS
│   ├── data/
│   │   ├── hotspots.json            # the junctions we monitor
│   │   └── special_days.csv         # Uttarayan, Navratri, matches, Rath Yatra...
│   ├── scripts/                     # small entry points run by hand or by GitHub Actions
│   │   ├── check_apis.py  collect_once.py  data_report.py
│   │   ├── train_models.py  snapshot_forecasts.py  score_forecasts.py  set_champion.py
│   ├── tests/                       # pytest
│   ├── requirements.txt
│   └── .env.example
├── frontend/                        # Next.js website
│   ├── app/                         # pages: / , /hotspots/[id], /plan, /model, /about
│   ├── components/                  # small components (layout, traffic, map, charts, ui)
│   ├── lib/                         # api.ts, types.ts, levels.ts, format.ts
│   └── .env.local.example
├── .github/workflows/               # collect.yml, daily.yml, train.yml, ci.yml
├── docs/                            # these docs
├── legacy/                          # v1 code (Phase 0 → deleted in Phase 8)
└── README.md
```

**Layering rule (keeps code easy to follow):**

```
routers/  →  services/  →  db.py / external APIs
   ↓             ↓
schemas.py    ml/ (features, model_store)
```

- **Routers** only read the request, call a service, and return a response. No business logic.
- **Services** do the work. They never import from routers.
- **`ml/`** never imports from `routers/`.

## 4. Technology choices

| Part | Choice | Why | Alternatives considered |
|---|---|---|---|
| Backend | **Python 3.12 + FastAPI** (sync `def` endpoints) | One language for API + ML + collector; automatic Swagger docs at `/docs`; type hints | Keep Express + Flask (3 services, 2 languages, harder to explain) |
| DB driver | **pymongo** (sync) | Documents are plain Python dicts; no ORM to learn | Motor (async; adds complexity), MongoEngine (ORM) |
| Database | **MongoDB Atlas M0** | Team already knows MongoDB; free 512 MB is plenty (~50 MB/year); GridFS stores model files | PostgreSQL (Neon/Supabase), fine but a new tool to learn |
| ML | **scikit-learn** Pipelines, pandas | Standard, well documented, everything the 4 models need | LightGBM/XGBoost (extra dependency; HistGradientBoosting is similar) |
| HTTP client | **requests** | Simplest to read | httpx |
| Scheduling | **GitHub Actions cron** | Free, versioned in the repo, emails on failure | cron-job.org → protected endpoint (fallback), Render cron (paid) |
| Frontend | **Next.js + Tailwind + shadcn/ui** (kept from v1) | Already set up; good components | — |
| Data fetching | **SWR** | Tiny, auto-refresh, caching, easy to explain | React Query (bigger) |
| Charts | **Recharts** (kept) | Already used in v1 | — |
| Map | **Leaflet + react-leaflet + OpenStreetMap tiles** | Free, no key | Mapbox/MapTiler (keys), Google Maps (paid) |
| Hosting | **Vercel** (web), **Render** (API), **Atlas** (DB) | Free tiers; Render free = 750 h/month = one always-on service | Railway, Fly.io, Koyeb |

## 5. Environments and ports

| | Local development | Production |
|---|---|---|
| Website | `http://localhost:3000` (`npm run dev`) | `https://<project>.vercel.app` |
| Backend | `http://localhost:8000` (`uvicorn app.main:app --reload`) | `https://<service>.onrender.com` |
| API docs (Swagger) | `http://localhost:8000/docs` | `https://<service>.onrender.com/docs` |
| Database | Atlas cluster, database **`trafficflow_dev`** | Same cluster, database **`trafficflow`** |
| Collector | Run by hand: `python -m scripts.collect_once` | GitHub Actions every 30 min (writes to `trafficflow`) |

> v1 used ports 3000/3001/5000/8000 inconsistently. v2 uses **3000 for the website and 8000 for the backend**, everywhere.

## 6. What happens when something fails

| Failure | What the user sees | Behaviour |
|---|---|---|
| TomTom down / quota exhausted | Health badge turns amber "Data delayed (75 min)"; last known values shown with "updated X ago" | Collector logs errors in `collection_runs`; GitHub emails on failed run |
| One hotspot fails | That hotspot shows "no recent data" | Other hotspots still saved |
| Open-Meteo down | Nothing visible; forecasts use "no rain, 28 °C" defaults | Logged as warning |
| MongoDB unreachable | Health badge red "Service unavailable" | API returns `503 DB_UNAVAILABLE`; **the server does not crash** |
| No model trained yet | Forecast area says "Collecting data: 9 of 14 days" | API returns `method: "baseline"` (from ≥3 days of data) or `409 NOT_ENOUGH_DATA` |
| Render server asleep | First request is slow (~30–60 s) | cron-job.org pings `/api/health` every 10 min to keep it awake (Phase 8) |
