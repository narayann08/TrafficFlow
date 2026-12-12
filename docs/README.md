# TrafficFlow v2 — Documentation

TrafficFlow v2 is a **live traffic and forecasting app for Ahmedabad**.

- **Live data:** it collects real congestion data for about 10 busy junctions every 30 minutes.
- **Learning:** it learns each junction's normal pattern.
- **Forecasts:** it predicts how busy each junction will be over the coming hours and days.
- **Honest accuracy:** every forecast is later checked against what really happened, and the app shows that real accuracy.

These docs are the **build plan**. Read this page first, then build the phases in `specs/` **in order**.

> **The v1 code has been removed.** Phase 0 parked it in `trafficflow-v1/`; that folder was deleted right after Phase 0. It survives only in the first commit of the git history.

---

## 1. How these docs are organised

```
docs/
├── README.md          ← you are here (overall plan, order, timeline, checklist)
├── specs/             ← ONE FILE PER PHASE. Build them in order: phase-0 → phase-8 (phase-9 is optional)
├── reference/         ← shared details that many phases point to (architecture, API, data model, ML…)
└── guides/            ← how to explain the project, glossary of terms, day-to-day runbook
```

| Folder | Read it when… |
|---|---|
| [`specs/`](specs/) | You are building. Each file is a self-contained to-do list with a "Definition of Done". |
| [`reference/`](reference/) | A phase says "see reference/…", or you need the exact name of an endpoint, field or env var. |
| [`guides/`](guides/) | You are presenting the project, onboarding a teammate, or something broke. |

**Rule:** if code and docs disagree, fix one of them right away. The names in `reference/` (endpoints, collections, fields, env vars) are the single source of truth.

---

## 2. Build order (phases)

| # | Phase file | What you get at the end | Needs |
|---|---|---|---|
| 0 | [phase-0-cleanup-and-setup](specs/phase-0-cleanup-and-setup.md) | Git repo, v1 parked in `trafficflow-v1/`, empty FastAPI backend with `/api/health`, MongoDB Atlas connected | — |
| 1 | [phase-1-data-sources-and-hotspots](specs/phase-1-data-sources-and-hotspots.md) | TomTom key, terms checked, 10 verified Ahmedabad hotspots, `check_apis.py` prints live speeds | 0 |
| 2 | [phase-2-data-collector](specs/phase-2-data-collector.md) | **Collector running every 30 min on GitHub Actions**, data piling up in MongoDB | 1 |
| 3 | [phase-3-backend-api](specs/phase-3-backend-api.md) | API for live status, history, weekly patterns, health — with tests | 2 |
| 4 | [phase-4-frontend-live-dashboard](specs/phase-4-frontend-live-dashboard.md) | New website: live map, junction pages, history and pattern charts. No fake data | 3 |
| 5 | [phase-5-ml-pipeline](specs/phase-5-ml-pipeline.md) | 4 models trained and compared fairly; best one saved | 2 + **≥14 days of data** |
| 6 | [phase-6-forecasts-and-planner](specs/phase-6-forecasts-and-planner.md) | Forecast API, forecast charts, "best time to travel" planner, model page | 4, 5 |
| 7 | [phase-7-accuracy-tracking-and-automation](specs/phase-7-accuracy-tracking-and-automation.md) | Daily "were we right?" scoring, weekly auto-retraining, monitoring | 6 |
| 8 | [phase-8-testing-deployment-handover](specs/phase-8-testing-deployment-handover.md) | CI, public deployment (Vercel + Render + Atlas), final README | 7 |
| 9 | [phase-9-stretch-ideas](specs/phase-9-stretch-ideas.md) | Optional extras (short-term "nowcast", routes, notifications…) | 8 |

```mermaid
flowchart LR
    P0["Phase 0<br/>Setup"] --> P1["Phase 1<br/>Data sources"]
    P1 --> P2["Phase 2<br/>Collector"]
    P2 --> P3["Phase 3<br/>Backend API"]
    P3 --> P4["Phase 4<br/>Live website"]
    P2 -->|"wait ≥14 days of data"| P5["Phase 5<br/>ML pipeline"]
    P4 --> P6["Phase 6<br/>Forecasts + planner"]
    P5 --> P6
    P6 --> P7["Phase 7<br/>Accuracy + automation"]
    P7 --> P8["Phase 8<br/>Deploy + handover"]
    P8 -.-> P9["Phase 9<br/>Stretch ideas"]
```

### Why the order matters: start collecting early

ML needs history. The models can only be trained once there are **at least 14 days** of real readings. So the collector (Phase 2) comes **as early as possible**. Phases 3 and 4 are built **while the data piles up**. Every day the collector is late is one less day of training data.

> 💡 If the collector is running by late December 2026, it will capture **Uttarayan (mid-January)**, when Ahmedabad's roads behave very differently. That makes a great real-world test for the model.

---

## 3. Suggested timeline (part-time team)

| Week | Work | Data collected by end of week |
|---|---|---|
| 1 | Phases 0, 1, 2 → collector live | ~0–3 days |
| 2 | Phase 3 (backend API) | ~10 days |
| 3 | Phase 4 (website), start Phase 5 exploration | ~17 days ✅ enough to train |
| 4 | Phase 5 (ML) + Phase 6 (forecasts) | ~24 days |
| 5 | Phase 7 (tracking + automation) | ~31 days |
| 6 | Phase 8 (deploy + polish) | ~38 days |

Each phase file has its own effort estimate. If you are faster or slower, that's fine. Just never let the collector stop.

---

## 4. Accounts and keys you will need

| Service | Why | Cost | Key / secret | Phase |
|---|---|---|---|---|
| **GitHub** | Code hosting + **GitHub Actions** (runs the collector on a schedule) | Free (public repo recommended, see [decisions-log D-11](reference/decisions-log.md#d-11-scheduling-with-github-actions)) | Repository secrets | 0 |
| **MongoDB Atlas** | Database (free M0 cluster, 512 MB) | Free | `MONGODB_URI` | 0 |
| **TomTom Developer** | Live traffic speeds | Free tier | `TOMTOM_API_KEY` | 1 |
| **Open-Meteo** | Weather (current + forecast) | Free, **no key** | — | 1 |
| **Render** | Hosts the Python backend | Free web service | Env vars set in dashboard | 8 |
| **Vercel** | Hosts the Next.js website | Free (Hobby) | Env vars set in dashboard | 8 |
| **cron-job.org** | Pings the backend so the free server doesn't sleep | Free | — | 8 |

All secrets live in `.env` files (never committed), GitHub Secrets, or the Render/Vercel dashboards. See [reference/config-and-security.md](reference/config-and-security.md).

---

## 5. Progress checklist

Tick these as you go. Each item matches a phase's "Definition of Done".

- [ ] **Phase 0:** repo initialised, v1 tagged `v1`, `GET /api/health` returns `"db": "connected"`
- [ ] **Phase 1:** TomTom terms checked and recorded (D-03), 10 hotspots verified, `check_apis.py` shows live speeds
- [ ] **Phase 2:** collector runs automatically; ≥95% of slots filled over 48 hours
- [ ] **Phase 3:** all live/history/pattern endpoints return real data; `pytest` passes
- [ ] **Phase 4:** website shows live map + junction pages from the real API; zero hard-coded numbers
- [ ] **Phase 5:** ≥14 days of data; comparison table printed; champion beats baseline (or baseline is honestly served)
- [ ] **Phase 6:** forecast + planner + model page working end to end
- [ ] **Phase 7:** 7 days of scored forecasts visible; weekly retrain workflow green
- [ ] **Phase 8:** public URL works; a fresh clone can be set up in ≤30 minutes using the README

---

## 6. Reference index

| Topic | File |
|---|---|
| What we're building and why, plus the honest review of v1 | [reference/product-vision.md](reference/product-vision.md) |
| System diagram, folder layout, tech choices | [reference/architecture.md](reference/architecture.md) |
| TomTom, Open-Meteo, holidays, hotspot list, request budget | [reference/data-sources.md](reference/data-sources.md) |
| MongoDB collections and example documents | [reference/data-model.md](reference/data-model.md) |
| Every API endpoint with example JSON | [reference/api.md](reference/api.md) |
| ML target, features, models, evaluation, champion rule | [reference/ml-design.md](reference/ml-design.md) |
| Pages, components, wireframes | [reference/frontend-design.md](reference/frontend-design.md) |
| How to write code that is easy to explain | [reference/code-style-guide.md](reference/code-style-guide.md) |
| Env vars, secrets, security | [reference/config-and-security.md](reference/config-and-security.md) |
| Why each big decision was made | [reference/decisions-log.md](reference/decisions-log.md) |
| Presenting / viva preparation | [guides/explaining-trafficflow.md](guides/explaining-trafficflow.md) |
| Words and abbreviations | [guides/glossary.md](guides/glossary.md) |
| Running, fixing and maintaining the app | [guides/runbook.md](guides/runbook.md) |
