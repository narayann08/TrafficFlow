# Data Sources

TrafficFlow v2 uses four sources. Only one needs an API key.

| Source | What we get | Key? | Used by |
|---|---|---|---|
| **TomTom Traffic Flow Segment Data** | Live speed vs free-flow speed on the road at a point | Yes, `TOMTOM_API_KEY` | Collector only |
| **Open-Meteo** | Current weather + 7-day hourly forecast (+ archive for gaps) | No | Collector, Predictor |
| **`holidays` Python library** | Indian public holidays (India + Gujarat) | No | Features |
| **`backend/data/special_days.csv`** (ours) | Local events: Uttarayan, Navratri, Rath Yatra, big matches | No | Features |

Map tiles for the website come from **OpenStreetMap** (no key). Details are in §5.

---

## 1. TomTom Traffic Flow Segment Data

### What it does
You give it a point (latitude, longitude). TomTom finds the road segment closest to that point. It returns how fast traffic is moving there **now** and how fast it moves when the road is empty (the "free-flow speed"). TomTom builds this from GPS data of many vehicles ("probe data").

### Request

```
GET https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json
    ?point=23.0130,72.5630
    &unit=KMPH
    &key=<TOMTOM_API_KEY>
```

- `absolute` = return actual speeds; `10` = zoom level (affects how the segment is chosen; 10 is the usual value).
- Verify the exact path in TomTom's current docs during Phase 1. TomTom also documents newer "Orbis" variants of its traffic APIs. Use whichever the developer portal lists for your key.

### Response (shortened)

```json
{
  "flowSegmentData": {
    "frc": "FRC2",
    "currentSpeed": 18,
    "freeFlowSpeed": 42,
    "currentTravelTime": 210,
    "freeFlowTravelTime": 90,
    "confidence": 0.93,
    "roadClosure": false,
    "coordinates": { "coordinate": [ { "latitude": 23.0128, "longitude": 72.5619 }, "..." ] }
  }
}
```

| Field | Meaning | We store as |
|---|---|---|
| `currentSpeed` | Average speed now (km/h) | `current_speed_kmph` |
| `freeFlowSpeed` | Speed when there is no traffic (km/h) | `free_flow_speed_kmph` |
| `currentTravelTime` | Seconds to drive this segment now | `current_travel_time_s` |
| `freeFlowTravelTime` | Seconds to drive it with no traffic | `free_flow_travel_time_s` |
| `confidence` | 0–1. How sure TomTom is (low = little live data, more guessing from history) | `confidence` |
| `roadClosure` | `true` if the road is closed | `road_closure` |
| `frc` | Functional Road Class. `FRC0` motorway … `FRC6` local street | `frc` |
| `coordinates` | Shape of the matched segment | Not stored; used in Phase 1 to verify the hotspot |

From these we compute the **congestion ratio** and **level**. See [ml-design.md §2](ml-design.md#2-what-we-predict-the-target).

### Free tier and quota

TomTom's free allowance has been described in two ways. Check **your own dashboard** in Phase 1:

- **2,500 free non-tile requests per day** (developer.tomtom.com pricing / FAQ), or
- **20,000 free Traffic Flow Segment Data requests per month** (newer docs.tomtom.com pricing pages).

Requests over the limit return **HTTP 429**. Our default plan (480 requests/day) fits **both** schemes; see §6.

### Terms of use: compliance gate (must be done in Phase 1)

⚠️ We could not confirm from TomTom's current terms whether we may **store** flow readings in our database, **show stored readings to many users**, and **train a model** on them. One secondhand report says the terms forbid caching results to serve several users. Before collecting data:

1. Read the current TomTom developer terms. Look for sections on caching/storing content, permitted use (evaluation, non-commercial), attribution, and machine learning or derived data.
2. Answer these 4 questions in writing:
   - Can we store Flow Segment Data responses in our own database? For how long?
   - Can we display stored values (or values derived from them) to multiple users?
   - Can we train an ML model on stored values and show its forecasts?
   - What attribution must we show?
3. If anything is unclear, **email TomTom developer support** with a short description: student, non-commercial project, about 10 points polled every 30 minutes, data stored privately for training a forecast model, forecasts shown with "© TomTom" attribution, no raw data redistributed.
4. Record the answer in [decisions-log.md, D-03](decisions-log.md#d-03-tomtom-as-the-live-traffic-source).
5. Act on the outcome:

| Outcome | What to do |
|---|---|
| Allowed | Continue with Phase 2. |
| Allowed with limits (e.g. keep data max N days, or show only derived values) | Add a MongoDB TTL index or restrict what the UI shows, then continue. |
| Not allowed | **Stop before Phase 2.** Pick another provider (check its terms the same way) and write a new provider module with the same `fetch_flow(lat, lon)` function (see [architecture.md](architecture.md)). Nothing else in the app changes. |

Rules we follow regardless of the outcome:

- Raw TomTom data is **never** committed to git, never offered as a download, and never published as a dataset.
- The website footer and map show **"Traffic data © TomTom"**.
- The project stays non-commercial.

---

## 2. Open-Meteo (weather)

Free, **no key, no sign-up**. Free-use limits: under 10,000 calls/day, 5,000/hour, 600/minute. Non-commercial use only. Data is licensed **CC BY 4.0**, so we must show attribution ("Weather data by Open-Meteo.com").

We use one point for the whole city, the **city centre at 23.0225, 72.5714**. Ahmedabad is small enough that one point represents rain and temperature well.

### Current weather (collector, once per run)

```
GET https://api.open-meteo.com/v1/forecast
    ?latitude=23.0225&longitude=72.5714
    &current=temperature_2m,precipitation,rain,weather_code,cloud_cover,wind_speed_10m,is_day
    &timezone=UTC
```

### Hourly forecast (predictor, cached 1 hour in memory)

```
GET https://api.open-meteo.com/v1/forecast
    ?latitude=23.0225&longitude=72.5714
    &hourly=temperature_2m,precipitation,rain,weather_code
    &forecast_days=7
    &timezone=UTC
```

### Archive (fill gaps in collected weather, e.g. after downtime)

```
GET https://archive-api.open-meteo.com/v1/archive
    ?latitude=23.0225&longitude=72.5714
    &start_date=2027-01-01&end_date=2027-01-14
    &hourly=temperature_2m,precipitation,rain,weather_code
    &timezone=UTC
```

> Always request `timezone=UTC` so stored times match our UTC rule ([data-model.md §1](data-model.md#1-rules-for-all-collections)).

Weather budget: 48 runs/day × 1 call = 48 calls/day, plus about 24/day of forecast refreshes. Far below the limit.

---

## 3. Holidays (`holidays` library)

```python
import holidays

gujarat_holidays = holidays.country_holidays("IN", subdiv="GJ", years=[2026, 2027])
date(2027, 1, 26) in gujarat_holidays   # True: Republic Day
```

- Verify in Phase 1 that your installed version supports the `"GJ"` subdivision. If it does not, use plain `"IN"` and add Gujarat-specific holidays to `special_days.csv`.
- The library's India calendar may miss or misdate lunar-calendar festivals. Check the dates it returns for the next 12 months against the Gujarat government holiday list.

## 4. Special days (`backend/data/special_days.csv`)

This is our own file of **local events that change traffic** and that no library knows about. It is the most "Ahmedabad-specific" part of the model, so keep it up to date.

```csv
date,name,type,note
2027-01-14,Uttarayan,festival,Kite festival - roads quiet daytime; VERIFY DATE
2027-01-15,Vasi Uttarayan,festival,Second day of kite festival; VERIFY DATE
YYYY-MM-DD,Rath Yatra,procession,Old-city route closures - fill real date
YYYY-MM-DD,Navratri night 1,festival,Evening/late-night traffic near garba venues - one row per night
YYYY-MM-DD,India vs ... (Narendra Modi Stadium),match,Heavy traffic around Motera / Chandkheda
```

| Column | Allowed values | Notes |
|---|---|---|
| `date` | `YYYY-MM-DD` (IST calendar date) | One row per day; multi-day events = several rows |
| `name` | free text | Shown in forecast hints |
| `type` | `festival`, `match`, `procession`, `other` | Becomes the `special_day_type` feature |
| `note` | free text | For humans only |

Rows with a placeholder date (`YYYY-MM-DD`) are skipped by the loader. Fill real dates when they are announced.

---

## 5. Map tiles (website)

- **Base map:** OpenStreetMap standard tiles via Leaflet: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`. Must show "© OpenStreetMap contributors". OSM's tile usage policy allows light use like ours but **not heavy traffic**. If the site becomes popular, switch to a free-tier provider (Carto, MapTiler, Stadia).
- **Optional live traffic overlay:** TomTom raster flow tiles. These count as *tile* requests (a separate, larger free allowance). The browser must send a key, so use a **second TomTom key** (`NEXT_PUBLIC_TOMTOM_MAP_KEY`). Restrict it to your website's domain in the TomTom dashboard if that option exists; if it can't be restricted, skip the overlay. **Never** put `TOMTOM_API_KEY` (the collector key) in frontend code.

---

## 6. Request budget

```
TomTom requests per day = active hotspots × (24 × 60 / COLLECT_INTERVAL_MIN)
```

| Hotspots | Interval | Requests/day | Requests/month | Fits 2,500/day? | Fits 20k/month? |
|---|---|---|---|---|---|
| **10** | **30 min** | **480** | **~14,600** | ✅ | ✅ (**default**) |
| 12 | 30 min | 576 | ~17,500 | ✅ | ✅ (tight) |
| 10 | 15 min | 960 | ~29,200 | ✅ | ❌ |
| 20 | 15 min | 1,920 | ~58,400 | ✅ | ❌ |

- Start with **10 hotspots every 30 min**.
- If your dashboard shows the **2,500/day** scheme, you may switch to 15 min (`COLLECT_INTERVAL_MIN=15`). Do this **before** Phase 5, because the model's time slots follow the interval.
- Leave headroom of at least 20% for manual tests (`check_apis.py`) and reruns.

---

## 7. Ahmedabad hotspot candidates

> ⚠️ **The coordinates below are approximate (±300 m) and must be verified in Phase 1** using the method in [phase-1](../specs/phase-1-data-sources-and-hotspots.md#step-4-pick-and-verify-10-hotspots). Put the point **on the main carriageway about 50–150 m before the junction**, not in the middle of the junction. Otherwise TomTom may match a side road.

| ✓ | `id` | Name | Area / road | Lat (approx) | Lon (approx) |
|---|---|---|---|---|---|
| ★ | `iskcon-cross-roads` | ISKCON Cross Roads | SG Highway × Satellite Rd | 23.0258 | 72.5072 |
| ★ | `thaltej-cross-roads` | Thaltej Cross Roads | SG Highway | 23.0500 | 72.5115 |
| | `sola-cross-roads` | Sola Cross Roads | SG Highway (north) | 23.0735 | 72.5175 |
| ★ | `shivranjani-cross-roads` | Shivranjani Cross Roads | 132 Ft Ring Rd, Satellite | 23.0237 | 72.5295 |
| | `nehrunagar-cross-roads` | Nehrunagar Cross Roads | 132 Ft Ring Rd | 23.0245 | 72.5440 |
| ★ | `paldi-cross-roads` | Paldi Cross Roads | Paldi | 23.0130 | 72.5630 |
| ★ | `vijay-cross-roads` | Vijay Cross Roads | Navrangpura | 23.0410 | 72.5505 |
| ★ | `income-tax-circle` | Income Tax Circle | Ashram Road | 23.0485 | 72.5675 |
| ★ | `nehru-bridge-ashram-road` | Nehru Bridge (Ashram Rd end) | River crossing | 23.0275 | 72.5735 |
| ★ | `kalupur-station` | Kalupur Railway Station | Old city / Sarangpur | 23.0265 | 72.6005 |
| ★ | `geeta-mandir` | Geeta Mandir | ST bus stand area | 23.0125 | 72.5925 |
| ★ | `ctm-cross-roads` | CTM Cross Roads | NH-48, Ramol | 22.9960 | 72.6345 |
| | `narol-cross-roads` | Narol Cross Roads | Narol–Aslali highway | 22.9710 | 72.5985 |

★ = suggested starting 10. They cover SG Highway (west), the ring road, the Ashram Road / river corridor, the old city and the south-east highway. The other three are spares if a ★ point doesn't verify well.

The final list lives in `backend/data/hotspots.json` (format in [data-model.md §3](data-model.md#3-hotspots-config-file-not-a-collection)).
