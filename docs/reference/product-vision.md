# Product Vision — TrafficFlow v2

## 1. The problem

Ahmedabad's main roads get badly congested, for example SG Highway, Ashram Road, the river bridges, Kalupur and the Narol–CTM belt. The congestion is **predictable in pattern but not in detail**. Office peaks, school runs, rain, Navratri nights, Uttarayan and cricket matches at the Narendra Modi Stadium all change it.

Commuters mostly ask two questions:

1. **"How bad is it right now at the junctions I pass?"**
2. **"When is the best time to go today or tomorrow?"**

Navigation apps answer the first question well. They rarely answer the second **in a way you can see and explain**: a clear forecast curve per junction, the reasons behind it, and an honest record of how often the forecast was right.

## 2. What TrafficFlow v2 is

A web app that:

- shows the **live congestion level** at about 10 key Ahmedabad junctions ("hotspots"), refreshed every 30 minutes;
- shows each junction's **history** and **typical weekly pattern** (heatmap by day × hour);
- **forecasts** congestion for every 30-minute slot of today and the next 6 days, using ML trained on our own collected data plus weather and holidays;
- suggests the **best time to travel** through one or more junctions within a time window;
- is **honest about accuracy**. It compares four models against a simple baseline, and it **tracks every day** how its forecasts compared to reality.

It is a student project, built to be **genuinely useful** and **easy to explain**.

## 3. Who it is for

| Person | What they want | Main page |
|---|---|---|
| Daily commuter (office on SG Highway, college in Navrangpura…) | "Is my route jammed now? When should I leave?" | `/` live, `/plan` |
| Weekend / occasional traveller | "Will Ashram Road be OK on Saturday evening?" | `/hotspots/[id]` |
| The team (Narayan, Arjun, Vency) and evaluators | "How does it work? Is the ML real and accurate?" | `/model`, `/about`, [guides/explaining-trafficflow.md](../guides/explaining-trafficflow.md) |

## 4. Honest review of v1 (why we are rebuilding)

| Area | Problem in v1 | Where |
|---|---|---|
| Data | ~1 month of a generic downloaded dataset for one unnamed location. Not Ahmedabad, not live, never updated. | `ml/dataset.csv` |
| Model inputs | Only hour, minute, day, is_weekend. Time alone cannot know about rain, holidays or events. | `ml/train.py:29` |
| Accuracy | 68% (KNN) / 71% (RF). RF **never** predicts the "high" class (recall 0.0). The random train/test split on time-series data makes even these numbers look better than reality. | `ml/metrics.json`, `ml/train.py:41` |
| Fake numbers in UI | Hard-coded "historical" accuracy curve, made-up "Consistency" radar score, fallback accuracy of 85% / 92% when the API fails. | `frontend/components/traffic-dashboard.tsx:76-99, 278-279` |
| Misleading UI | "System Online" badge is always green. Weekends always say "Low Traffic Expected". The model's overall test accuracy is shown as if it were confidence in *this* prediction. | same file |
| Architecture | 3 servers in 3 languages (Next.js, Express, Flask). A 100-attempt "waking up" loop hides cold starts. | whole repo |
| Reliability | Express exits if MongoDB is down; ports differ between README (3000) and code (8000). | `backend/src/config/db.js`, `backend/src/server.js` |
| Security / hygiene | `DELETE /api/history/:id` has no auth; `.gitignore` lines with leading spaces don't match; not a git repo; TypeScript errors ignored at build. | various |

None of this is a disaster for a first version. v2 fixes it by starting from **real data** and **honest evaluation**.

## 5. Goals

1. **Real, live data** for Ahmedabad, collected automatically and reliably.
2. **Forecasts that beat a simple baseline**, shown with honest, tracked accuracy.
3. **Usable app**: fast, mobile-friendly, clear states (loading, stale data, offline), no fake numbers.
4. **Simple code** that any team member can read and explain (see [code-style-guide.md](code-style-guide.md)).
5. **Runs free**: free tiers only (Atlas, Render, Vercel, GitHub Actions, TomTom free tier, Open-Meteo).

## 6. Non-goals (things we will NOT do)

- Turn-by-turn navigation or full route planning (we focus on junctions; see Phase 9 for a route idea).
- Counting vehicles or predicting accidents.
- Commercial use. The free data tiers we use are for non-commercial/evaluation use.
- Covering the whole city. We cover a chosen set of hotspots (more can be added via config).
- Republishing raw third-party data (no "download the dataset" button). See [data-sources.md](data-sources.md).

## 7. Features and priority

| Feature | Priority | Phase |
|---|---|---|
| Live status of every hotspot (level, speed vs free-flow speed, delay) | MVP | 3, 4 |
| City map with coloured hotspot markers | MVP | 4 |
| Real health badge ("Live · updated 7 min ago" / "Data delayed" / "Offline") | MVP | 3, 4 |
| History chart (last 24 h / 7 days) per hotspot | MVP | 3, 4 |
| Typical-week heatmap per hotspot | MVP | 3, 4 |
| Day forecast per hotspot (48 × 30-min slots, up to 6 days ahead) | MVP | 5, 6 |
| "Best time to travel" planner | MVP | 6 |
| Model page: comparison table, feature importance, data stats | MVP | 6 |
| Tracked daily accuracy vs reality | MVP | 7 |
| Weekly automatic retraining | MVP | 7 |
| Short-term "nowcast" (next 1–2 h using latest readings) | Later | 9 |
| Route ETA, incidents layer, "leave now" notifications, PWA, more cities | Later | 9 |

## 8. Success criteria

| # | Criterion | How we measure |
|---|---|---|
| S1 | Collector is reliable | ≥ 95% of expected slots filled over any 7-day period (`scripts/data_report.py`) |
| S2 | ML adds value | Champion model's test MAE is ≥ 5% better than the baseline's ([ml-design.md](ml-design.md#7-picking-the-champion)) |
| S3 | Honest tracking | ≥ 7 consecutive days of scored forecasts visible on `/model` |
| S4 | No fake numbers | Code search finds no hard-coded metrics or "simulated" data in `frontend/` |
| S5 | Usable | Pages load in < 3 s when the backend is warm; works on a phone screen |
| S6 | Explainable | Every team member can give the 2-minute pitch and answer the viva questions in [explaining-trafficflow.md](../guides/explaining-trafficflow.md) |
| S7 | Reproducible | A new developer sets up locally in ≤ 30 min using the root README |
