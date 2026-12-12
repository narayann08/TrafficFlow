# Explaining TrafficFlow

> For presentations, the viva and interviews. Use your own words, but keep the facts exactly as they are here. Fill in the `__` blanks with **your real numbers** once Phases 5 and 7 are done, and never use the example numbers from other docs.

---

## 1. The 2-minute pitch

> "Traffic in Ahmedabad is unpredictable: the same trip through Paldi or ISKCON can take 15 minutes or 40. Map apps tell you how bad it is *right now*, but not whether you'd be better off leaving at 8:00 or 9:30 tomorrow.
>
> TrafficFlow watches **10 major Ahmedabad junctions**. Every 30 minutes, an automatic job asks TomTom how fast traffic is moving there compared to an empty road, and records the weather from Open-Meteo. That's real, live data, about __ readings so far.
>
> From that history, we trained four models to predict congestion for any half-hour of the next 7 days: a simple average as the **baseline**, plus KNN, Random Forest and Gradient Boosting. We test them like real life: trained on older days, tested on newer days they've never seen. The best one is only used if it beats the simple average. Ours is **__**, with an average error of **__ km/h**.
>
> And we don't just claim accuracy. Every night the system checks yesterday's forecasts against what really happened. Over the last __ days, it got the traffic level right **__%** of the time, compared to __% for the simple average.
>
> On the website you can see live traffic on a map, each junction's forecast for the week, and a trip planner that tells you the best time to leave. Everything runs by itself: collecting, checking and retraining every week, on free cloud services."

## 2. The whole system in one breath

**Collect → Store → Learn → Serve → Show → Check.**

| Step | What happens | Where in the code |
|---|---|---|
| Collect | Every 30 min, GitHub Actions runs the collector: TomTom speed for 10 junctions + current weather | `services/collector.py` |
| Store | One document per junction per half-hour in MongoDB Atlas | `readings`, `weather` collections |
| Learn | Weekly: 4 models trained and compared; the best one (if it beats the baseline) becomes champion | `app/ml/train.py` |
| Serve | FastAPI answers the website: live status, history, forecasts, model info | `app/routers/` |
| Show | Next.js website: map, junction pages, planner, model page | `frontend/app/` |
| Check | Nightly: yesterday's saved forecasts vs real readings → tracked accuracy | `scripts/score_forecasts.py` |

Diagram: [architecture.md](../reference/architecture.md).

## 3. Follow one reading through the system

1. **09:30 IST (04:00 UTC):** GitHub's scheduler starts `collect.yml`, which runs `scripts/collect_once.py` → `collector.run_collection()`.
2. For Paldi, `tomtom.fetch_flow()` gets `currentSpeed: 18`, `freeFlowSpeed: 42` → ratio `18 / 42 = 0.43` → level **high** (`levels.py`: 0.40–0.59).
3. Weather is fetched once for the city: no rain, 31 °C.
4. The reading is **upserted** with `slot_time = 04:00 UTC`. If the job ran twice, there would still be only one document.
5. A commuter opens the site. SWR calls `GET /api/traffic/live` → `traffic_data.get_live()` → the newest reading per junction → JSON. The map draws Paldi's circle in the "high" colour from `lib/levels.ts`.
6. **That night**, `score_forecasts.py` finds the forecast saved at 00:15 for Paldi 09:30 (say 0.47, high) and compares it with this reading (0.43, high): level right, error 0.04.
7. **On Sunday**, this reading becomes one of the rows the models train on.

## 4. The ML in plain words

- **What we predict:** how fast traffic moves compared to an empty road (the **congestion ratio**, 0–1), then we turn it into Low / Normal / High / Heavy.
- **What the model knows:** the junction, the time of day, the day of the week, holidays and festivals, and the weather forecast. All of these are **known in advance**, which is why we can forecast days ahead.
- **What it doesn't know:** accidents, road works and VIP movements. Those surprises are why no forecast is perfect.
- **How we test it:** like a weather forecaster. Train on the past and score on the following days, never the other way round.
- **Why a baseline:** "the usual for this time and day" is already a decent guess. If ML can't beat that by at least 5%, we don't use ML, and the app says so.
- **Why it stays honest:** every forecast is saved before the day starts and scored the next night. The accuracy on the website is measured, not claimed.

## 5. Our numbers (fill in)

| What | Value | Where to find it |
|---|---|---|
| Junctions | 10 | `hotspots.json` |
| Days of data at last training | __ | `/api/model` → `training_data` |
| Readings collected | __ | Atlas / `data_report` |
| Collector fill rate (last 7 days) | __% | `data_report --days 7` |
| Champion model | __ | `/model` |
| Test MAE (ratio / km/h) | __ / __ | `/model` comparison table |
| Better than baseline by | __% | `vs_baseline_pct` |
| Level accuracy on test days | __% | `/model` |
| Tracked level accuracy (last 30 days) | __% (baseline __%) | `/model` → tracked accuracy |
| Most important features | __, __, __ | `/model` → feature importance |

## 6. Demo script (5 minutes)

| Time | Show | Say |
|---|---|---|
| 0:00 | Home page on a phone | "Live traffic at 10 junctions. Colours are levels. The badge shows the data is __ minutes old." |
| 0:45 | Tap Paldi | "Right now it's HIGH: __ km/h against __ km/h on an empty road. The solid line is today so far, the dashed line our forecast." |
| 1:30 | Pick tomorrow / a rainy day | "This is tomorrow. The hints explain why the evening looks worse: Friday, plus rain in the forecast." |
| 2:15 | `/plan` with 2 junctions, 08:00–11:00 | "Going ISKCON to Paldi in the morning? 08:00 is the best time, 09:30 the worst." |
| 3:00 | `/model` | "Four models compared with the baseline, on days they never saw. And here is the accuracy tracked every day since __." |
| 4:00 | GitHub → Actions | "All of this runs by itself: collection every 30 minutes, nightly checks, weekly retraining." |
| 4:30 | Back to home | "Limitations: __ weeks of data and 10 junctions. Next: a 2-hour nowcast and 'leave now' alerts." |

**Before the demo:** open the site 2 minutes early (Render may be asleep), check the health badge is green, and keep screenshots in `docs/images/` in case the internet fails.

## 7. Likely questions and good answers

**Q1. Why didn't you keep the original Kaggle dataset?**
It was about one month of vehicle counts at one unknown place, it never updated, and it wasn't Ahmedabad. The model could only see the time and the day, and it never caught the "high" traffic class (recall 0). We replaced it with live measurements from real Ahmedabad junctions.

**Q2. Where does the live data come from, and are you allowed to use it?**
From TomTom's Traffic Flow API (free tier) and Open-Meteo for weather. Before collecting, we checked TomTom's terms on storing data and using it for ML (Phase 1 compliance check). We show "© TomTom", we never publish the raw data, and users never call TomTom directly. Only our collector does, on a fixed budget of __ calls per day.

**Q3. Why predict a ratio instead of directly predicting the level?**
A ratio keeps more information: 0.41 and 0.59 are both "high", but they're very different. Predicting the number and converting it to a level afterwards lets us measure errors in km/h, and we can change level thresholds without retraining.

**Q4. Why split by time and not randomly?**
Neighbouring half-hours are almost identical. With a random split, the test set has near-copies of training rows, so the score looks great but means nothing. A time split tests on future days, exactly like real use.

**Q5. Why do you need a baseline?**
Without one, "74% accuracy" has no meaning. If simply averaging past traffic for that time and day already gets 68%, the model only adds 6 points. The baseline keeps us honest, and it's also our fallback when the ML isn't good enough.

**Q6. Why did __ win?**
*(Adapt to your result.)* Tree models handle interactions naturally ("weekday **and** 18:00 **and** this junction") and don't care about feature scales. KNN averages similar past slots, which works but blurs sharp peaks and is sensitive to how features are scaled. Gradient boosting builds trees that correct each other's mistakes, which usually gives the lowest error on table data like ours.

**Q7. How accurate is it, really?**
On test days, the champion's average error is __ km/h, and it gets the level right __% of the time (__% better than the baseline's error). Since going live, tracked accuracy is __% over __ days. That's a share of half-hour slots where the predicted level matched reality. It is **not** a confidence for one prediction.

**Q8. What has the model actually learned?**
Permutation importance says the most useful inputs are __, __ and __. That makes sense: time of day drives rush hours, the junction sets the overall level, and weekdays differ from weekends.

**Q9. How can you use weather to predict next week?**
For forecasts we use Open-Meteo's **forecast** for those hours. For training we used the weather that **actually** happened. Forecasts are less precise than actual weather, so rain-related predictions are a bit less reliable further ahead. We know this and list it as a limitation.

**Q10. What happens if a new model is worse?**
It never goes live. Weekly, the new model is tested on the last week of data, which no model has seen, and it only replaces the current one if it's at least as accurate. If something still goes wrong, we can roll back to any of the last 8 versions with one command.

**Q11. What happens if TomTom or the collector fails?**
Each request is retried, one failing junction doesn't stop the others, and every run is logged. If no data arrives, the website says the data is stale instead of pretending, and our nightly check fails, so GitHub emails us.

**Q12. Why FastAPI, MongoDB and one backend instead of the old three servers?**
v1 needed Node, Python and Flask talking to each other, so it was three things to run and break. ML is in Python anyway, so one Python backend does everything. MongoDB stores JSON-like documents that match our readings, Atlas has a free tier, and it can also store the model files (GridFS) so they survive server restarts.

**Q13. How do you keep the API key and database password safe?**
They're environment variables: in a local `.env` file that's never committed, and in GitHub, Render and Vercel settings. Error messages never include the request URL (which contains the key). Admin endpoints need a secret token. If anything leaks, we rotate it (we have a written procedure).

**Q14. What are the limitations?**
- Only __ weeks of data, so no yearly patterns (monsoon, Diwali) yet.
- 10 junctions, not the whole city; each is one road segment, in one direction.
- TomTom's speeds are estimates from connected devices; at night, confidence is lower.
- The model can't foresee accidents or road works.
- Free hosting sleeps when idle and can be slow on the first load.

**Q15. Do you collect personal data?**
No. We store average speeds per road segment from TomTom and city weather. There are no users, logins or locations. (If you build the Phase 9 Telegram alerts, you then store chat ids, which needs a privacy note.)

**Q16. Why 30-minute slots?**
It matches traffic changes well enough for planning, and it keeps the TomTom free quota safe: 10 junctions × 48 runs = 480 calls a day. 15 minutes would double that, which is still possible, depending on the quota.

**Q17. How would you add another city?**
Add its junctions to the config with a `city` field, its timezone and holidays, and check the API budget. The code doesn't hard-code Ahmedabad, so it's mostly configuration.

**Q18. What would you build next?**
A 2-hour "nowcast" that also uses the latest readings (it must beat "traffic stays the same"), and Telegram alerts that tell you when to leave. See [phase 9](../specs/phase-9-stretch-ideas.md).

## 8. Who explains what

Everyone should be able to give the 2-minute pitch and the "Explain it in 3 sentences" of every phase. For deep questions, agree on one person per area:

| Area | Phases | Person |
|---|---|---|
| Data sources, collector, data quality | 1, 2 | __ |
| Backend API, database, deployment | 0, 3, 8 | __ |
| Machine learning, accuracy tracking | 5, 6, 7 | __ |
| Website and design | 4, 6 | __ |

## 9. Words to use carefully

| Say | Don't say |
|---|---|
| "level right __% of the time on unseen days" | "__% confident" / "__% accurate predictions" (without context) |
| "forecast" | "guarantee" |
| "TomTom's measured speed" | "real-time GPS of all cars" |
| "beats the baseline by __%" | "AI-powered" (on its own) |
| "we don't know yet; we have __ weeks of data" | anything you can't show on `/model` |
