# Phase 9: Stretch Ideas (optional)

> **Goal:** A menu of improvements to try **after** v2.0.0 is live. Each one is small enough to do on its own and explain on its own. Pick one or two. Don't try all of them.

| | |
|---|---|
| **Effort** | 1–5 days per idea |
| **Needs** | Phase 8 (v2.0.0 released) |
| **Unlocks** | v2.1, v2.2… |

---

## 1. Why this phase matters

v2.0.0 answers "how is traffic now?" and "how will it be later today or this week?". The ideas below make it more **useful** (alerts, routes), more **accurate** (nowcast, uncertainty) or more **trustworthy** (drift alerts, explanations). Every idea keeps the v2 rules: honest numbers, a baseline to beat, and quota-safe data collection.

## 2. Prerequisites

- v2.0.0 live and stable for at least a week (collector ≥ 95%, daily scores arriving).
- Read the idea's "Quota cost" before starting. Anything that calls TomTom must fit the budget in [data-sources.md](../reference/data-sources.md#6-request-budget).

## 3. How to choose

| # | Idea | Value | Effort | TomTom cost |
|---|---|---|---|---|
| 9.1 | Nowcast (next 2 hours) | ★★★ | 3–4 days | none |
| 9.2 | Uncertainty bands | ★★ | 1–2 days | none |
| 9.3 | Corridors (named routes) | ★★ | 1 day | none |
| 9.4 | Route travel times | ★★★ | 3 days | +48 to +144/day |
| 9.5 | Incidents layer | ★★ | 2 days | +48/day |
| 9.6 | "Leave now" alerts (Telegram) | ★★★ | 3 days | none |
| 9.7 | Installable app (PWA) | ★ | 1 day | none |
| 9.8 | Drift alarm | ★★ | 1 day | none |
| 9.9 | Per-prediction explanations (SHAP) | ★ | 2 days | none |
| 9.10 | More cities | ★★ | 2–3 days | +480/day per 10 hotspots |
| 9.11 | Weather per junction | ★ | 1 day | none |

**Good first picks:** 9.1 (biggest accuracy gain for "the next hour") and 9.6 (biggest usefulness gain).

---

## 4. The ideas

### 9.1 Nowcast: the next 2 hours, using what's happening right now

**Why:** the v2 model only uses things known days ahead (time, day, holiday, weather forecast). For the **next hour**, the best clue is the traffic **right now**. If Paldi is jammed at 18:00, it's probably still jammed at 18:30.

**How:**
- A second model, `nowcast`, with extra **lag features**: ratio at this hotspot 30, 60 and 90 minutes ago, and the change over the last hour.
- It predicts `t + 30 min`, `t + 60 min` … `t + 120 min` (one model per horizon, or the horizon as a feature).
- **New baseline to beat: "persistence"** (the next value equals the current value). It's surprisingly strong for 30 minutes.
- API: `GET /api/forecast/{id}/next?hours=2`. The UI shows it as the first part of today's forecast line.

**Watch out:** lag features need **recent readings at prediction time**. If the collector missed the last run, fall back to the day model and say so. The time-based split is even more important here. Build lag features **within each hotspot**, sorted by time (`groupby("hotspot_id").shift()`).

### 9.2 Uncertainty bands: "between HIGH and HEAVY"

**Why:** a single line suggests more certainty than we have. A band is more honest.

**How:** train two extra `HistGradientBoostingRegressor(loss="quantile", quantile=0.1)` and `quantile=0.9` models. Show the 10–90% range as a shaded area on the forecast chart. Track **coverage** in the daily score: about 80% of real values should fall inside the band. If far fewer do, the bands are too narrow.

### 9.3 Corridors: named routes

**Why:** people think in routes ("SG Highway", "Ashram Road"), not single junctions.

**How:** `backend/data/corridors.json` = `[{ "id": "ashram-road", "name": "Ashram Road", "hotspots": ["income-tax-circle", "nehru-bridge-ashram-road", "paldi-cross-roads"] }]`. The planner gets presets, and the home page gets a "Corridors" tab (average of its junctions). No new data or model is needed.

### 9.4 Route travel times (TomTom Routing API)

**Why:** "it will take 24 minutes instead of 15" is more useful than "HIGH".

**How:** for **2–3 fixed routes** (e.g. Thaltej → Kalupur), the **collector** asks the TomTom Routing API for the travel time with live traffic each run, and stores `travel_time_s` and `no_traffic_travel_time_s`. Model the ratio exactly like the junctions.

**Quota rule:** users **never** trigger routing calls (same rule as flow data). 3 routes × 48 runs = **+144 requests/day**. Check the Routing API terms in the same compliance step as Phase 1.

### 9.5 Incidents layer

**Why:** shows *why* a junction is red (accident, road works, closure).

**How:** the collector calls the TomTom **Traffic Incidents** API once per run for a bounding box around the city (**+48 requests/day**). Store incidents with a TTL of a few hours and show icons on the map. Don't use incidents as a feature in the **day-ahead** model, because they aren't known in advance. They are fine for the nowcast (9.1).

### 9.6 "Leave now" alerts (Telegram bot)

**Why:** the planner only helps if people remember to open it.

**How:**
- Create a bot with Telegram's @BotFather (free). Users send `/watch paldi-cross-roads 08:30` to the bot.
- A small workflow (every 30 min, after collection) checks the forecast + live status and sends "Paldi is HEAVY now. Leaving 30 min later looks better (NORMAL)".
- Store only the Telegram chat id, the junction and the time. **This is personal data:** write a short privacy note, add `/stop` to delete it, and keep the bot token in secrets.

### 9.7 Installable app (PWA)

**Why:** an icon on the phone's home screen, with a full-screen app feel.

**How:** add `app/manifest.ts` (name, icons, theme colour) and icons in `public/`. Add offline support only for the app shell. **Never** show cached traffic data as if it were live; show "offline" instead.

### 9.8 Drift alarm

**Why:** traffic patterns change (a new flyover, metro construction, the monsoon). The model can quietly get worse.

**How:** in `daily.yml`, after scoring, add `python -m scripts.check_drift`. It **fails** (so GitHub emails you) if the model's 7-day average level accuracy has been **below the baseline's** for 5 days in a row, or if one hotspot's MAE doubled compared to its 4-week average. Then retrain by hand, or check that hotspot's segment in the runbook.

### 9.9 Per-prediction explanations (SHAP)

**Why:** "why is tomorrow 18:00 HEAVY?" gets a real answer from the model, not rules.

**How:** the `shap` library on the champion for one forecast, showing the top 3 contributions ("Friday evening +, rain +, holiday −"). **Costs:** a bigger dependency, slower requests, and harder to explain correctly. Compute it in the daily job for snapshots, not per request. The rule-based hints from Phase 6 are often enough. Only do this if your team is comfortable explaining SHAP values in the viva.

### 9.10 More cities

**Why:** the code is already config-driven.

**How:** add `city` to each hotspot and to readings; city-specific timezone, holiday subdivision (e.g. `MH` for Mumbai) and special days file; one Open-Meteo call per city. The UI gets a city switcher. **Quota:** every 10 hotspots at 30-min collection = +480 requests/day, so recheck the budget ([data-sources.md](../reference/data-sources.md#6-request-budget)).

### 9.11 Weather per junction

**Why:** in the monsoon, rain can be very local.

**How:** call Open-Meteo per hotspot instead of once for the city centre (10 calls per run = 480/day, well within Open-Meteo's free limit). Expect a **small** gain. Ahmedabad is compact, and the forecast grid is a few km wide. Measure it with the normal comparison table before keeping it.

---

## 5. Ideas we decided against (and why)

| Idea | Why not |
|---|---|
| Call TomTom live for every user request | Breaks the quota and makes costs unpredictable. The collector-only rule stays. |
| Deep learning (LSTM / Transformer) | Weeks of data, not years. A tuned gradient-boosting model with good features will match or beat it, and it's far easier to explain. |
| Scraping Google Maps traffic | Against Google's terms. Not allowed. |
| Publishing our collected TomTom data as an open dataset | Most likely not allowed by TomTom's terms. Share code and aggregated accuracy numbers only. |
| Predicting exact vehicle counts | We don't measure vehicles. Speed ratio is what we have and what people feel. |

## 6. Definition of Done (for any idea)

- [ ] It has a short design note added to [decisions-log.md](../reference/decisions-log.md) (context → decision → consequences).
- [ ] Any new model is compared against a **baseline** with a time-based split, and the numbers are on `/model`.
- [ ] The TomTom request budget is recalculated and still fits, with margin.
- [ ] Tests for the new code; CI green.
- [ ] The README and the relevant reference doc are updated.
- [ ] You can explain it in 3 sentences.

## 7. How to verify

For any model idea: run the normal comparison (`python -m scripts.train_models --dry-run`, extended for the new model) and keep the change **only if** it beats the current champion on the same test days. For any UI idea: the manual checklist from [phase 8](phase-8-testing-deployment-handover.md#step-9-final-manual-test-desktop--phone).

## 8. Common pitfalls

| Problem | Fix |
|---|---|
| Nowcast looks amazing in testing | Check for leakage: a lag feature must only use readings from **before** the predicted slot. |
| Quota exceeded after adding routes/incidents | You forgot to recompute the budget, or a retry loop multiplies calls. Check `tomtom_requests` in `collection_runs`. |
| Telegram bot spams people | Send at most one alert per watch per day, and always include `/stop`. |
| Too many ideas at once | Pick one, ship it, measure it, then pick the next. |

## 9. Explain it in 3 sentences

> After v2.0.0, we kept a list of improvements, each small enough to ship and measure on its own. The most valuable ones are a 2-hour "nowcast" that uses the latest readings and must beat the "traffic stays the same" baseline, and Telegram alerts that tell commuters when to leave. Every idea follows the same rules as the main app: compare against a baseline, keep TomTom calls inside the collector's budget, and report the real numbers.
