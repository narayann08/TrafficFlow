# Frontend Design

The website keeps v1's **traffic-light brand** (red / yellow / green, the traffic-light logo, the Bebas Neue display font, dark theme). Everything else is rebuilt around **real data** and **clear states**.

## 1. Pages

| Route | Name | What it shows | Phase |
|---|---|---|---|
| `/` | Live | City summary, map with coloured hotspot markers, ranked hotspot list | 4 |
| `/hotspots/[id]` | Junction | Live card, today's chart (actual, plus forecast from Phase 6), last 7 days, typical-week heatmap | 4 (+6) |
| `/plan` | Plan a trip | Pick 1–3 junctions, a date and a time window → best and worst times | 6 |
| `/model` | How it works | 4-step explanation, model comparison, feature importance, tracked accuracy, data stats, limitations | 6 (+7) |
| `/about` | About | Team, data sources and licences, disclaimer | 4 |

### Shared layout

```
┌──────────────────────────────────────────────────────────────────────┐
│ 🚦 TrafficFlow   Live  Plan  How it works  About      ● Live · 7 min │  ← header + HealthBadge
├──────────────────────────────────────────────────────────────────────┤
│                              page content                            │
├──────────────────────────────────────────────────────────────────────┤
│ Traffic data © TomTom · Weather: Open-Meteo.com (CC BY 4.0) ·        │
│ Map © OpenStreetMap contributors · Forecasts are estimates.          │  ← footer (attribution is REQUIRED)
└──────────────────────────────────────────────────────────────────────┘
```

**HealthBadge** (from `GET /api/health`, refreshed every 60 s):

| Condition | Badge |
|---|---|
| `status: "ok"` | 🟢 "Live · updated 7 min ago" |
| `status: "degraded"` and `is_fresh: false` | 🟡 "Data delayed · last update 82 min ago" |
| `status: "degraded"` (fresh, no model) | 🟢 "Live" (the forecast area explains separately) |
| `status: "down"` or request fails | 🔴 "Service unavailable" |

### `/` Live

```
┌────────────────────────────────────────────────────────────────────┐
│ City flow now: 71% of free-flow speed  [NORMAL]   ☀ 27°C, no rain │
│ Worst right now: Paldi Cross Roads (HIGH, 18 km/h)                 │
├───────────────────────────────────────┬────────────────────────────┤
│                                       │ 1. Paldi Cross Roads  HIGH │
│        Leaflet map of Ahmedabad       │    18 / 42 km/h  +2.0 min  │
│     ● coloured marker per hotspot     │ 2. Kalupur Station  HIGH   │
│     (click → popup → junction page)   │    ...                     │
│                                       │ ...                        │
│                                       │ 10. Thaltej X Rds   LOW    │
└───────────────────────────────────────┴────────────────────────────┘
```

On mobile, the list goes **under** the map.

### `/hotspots/[id]` Junction

```
┌────────────────────────────────────────────────────────────────────┐
│ ← Live   Paldi Cross Roads · Paldi · northbound to Ashram Road     │
├───────────────────────┬────────────────────────────────────────────┤
│ NOW: HIGH (slow)      │ Today                                      │
│ 18 km/h (normal 42)   │ ratio ▲ ── actual so far                   │
│ +2.0 min on this road │       │ ┄┄ forecast (Phase 6)              │
│ updated 7 min ago     │       └──────────────────────────── time ▶ │
├───────────────────────┴────────────────────────────────────────────┤
│ Typical week (last 4 weeks)       Mon ▓▓▒▒░░…  (7 × 24 heatmap)    │
├────────────────────────────────────────────────────────────────────┤
│ Last 7 days (line chart)                                           │
├────────────────────────────────────────────────────────────────────┤
│ Things that affect today's forecast: • Rain expected 17:00–19:00   │  (Phase 6)
└────────────────────────────────────────────────────────────────────┘
```

Before Phase 6, the forecast line is replaced by a card: **"Forecasts start after 14 days of data — 9 of 14 days collected"**, built from `health.data.days_collected`.

### `/plan` Plan a trip (Phase 6)

```
Junctions on my route: [ISKCON ×] [Paldi ×] [+ add]   Date: [Thu 21 Jan ▾]   From [08:00] To [11:00]
──────────────────────────────────────────────────────────────────────────────────────────────
✅ Best: leave around 08:00 — LOW (84% of free-flow speed)
⚠️ Avoid: 10:00 — HIGH (51%)
Bar chart: one bar per 30-min slot, coloured by level
Based on: Gradient Boosting model (version 2027-01-17) · weather forecast from Open-Meteo
```

### `/model` How it works (Phase 6, accuracy chart in Phase 7)

1. **How it works in 4 steps:** Collect → Learn → Forecast → Check (simple icons and one sentence each).
2. **Current model card:** name, trained on X days (dates), Y readings, Z junctions.
3. **Comparison table:** Baseline / KNN / Random Forest / Gradient Boosting with MAE (km/h), level accuracy, macro-F1, "vs baseline". The champion row is highlighted.
4. **What the model looks at:** feature-importance bar chart.
5. **Were we right? (Phase 7):** daily level accuracy, model vs baseline, last 30 days.
6. **Limitations:** the list from [ml-design.md §11](ml-design.md#11-known-limitations-say-these-openly).

If `status: "collecting_data"`: show the progress bar "9 of 14 days" and the 4-step explanation only.

## 2. States every data component must handle

| State | Show |
|---|---|
| Loading | Skeleton blocks (shadcn `Skeleton`), never a blank area |
| Slow first load | If loading takes > 5 s, add under the skeleton: "The server is waking up. This can take up to a minute." (free hosting sleeps when idle). SWR keeps retrying; no hand-made retry loop. |
| Error | Short message + "Retry" button; **never** fall back to invented numbers |
| Empty | Friendly explanation (e.g. "No readings for this junction yet") |
| Stale | Normal content + amber "updated 82 min ago" text |
| Baseline mode | Small note "Based on historical averages (ML model not trained yet)" |

## 3. Things to REMOVE from v1

- `HISTORICAL_DATA` (fake 24-hour accuracy curve) and the fake "Consistency" radar value.
- Fallback accuracies `85` / `92` when metrics fail.
- Always-green "System Online" badge.
- "Low Traffic Expected" for every weekend, and the hard-coded "Traffic Pattern Preview" bar heights.
- The 100-attempt "waking up ML models" retry loop (Phase 8 keeps the server warm instead).
- The prediction history table with DELETE buttons (replaced by tracked accuracy).
- Showing overall test accuracy as if it were confidence in a single prediction.
- `typescript.ignoreBuildErrors` in `next.config.mjs`.

## 4. Code structure

```
frontend/
├── app/
│   ├── layout.tsx                 # fonts, header, footer, theme
│   ├── page.tsx                   # Live
│   ├── hotspots/[id]/page.tsx
│   ├── plan/page.tsx
│   ├── model/page.tsx
│   └── about/page.tsx
├── components/
│   ├── brand/traffic-light-logo.tsx      # moved from v1
│   ├── layout/site-header.tsx  site-footer.tsx  health-badge.tsx
│   ├── traffic/level-badge.tsx  city-summary.tsx  hotspot-list.tsx  hotspot-live-card.tsx
│   ├── map/traffic-map.tsx               # dynamic import, ssr: false (Leaflet needs the browser)
│   ├── map/traffic-map-inner.tsx
│   ├── charts/history-chart.tsx  pattern-heatmap.tsx  forecast-chart.tsx
│   ├── charts/model-comparison-table.tsx  accuracy-chart.tsx  feature-importance-chart.tsx
│   ├── states/loading-card.tsx  error-card.tsx  collecting-data-card.tsx
│   └── ui/                               # shadcn components that are actually used
├── lib/
│   ├── api.ts        # one function per endpoint, typed
│   ├── types.ts      # TypeScript types that mirror reference/api.md
│   ├── levels.ts     # level → label, colour, description (single source for the UI)
│   └── format.ts     # IST time formatting, "x min ago", km/h
└── hooks/
    └── use-api.ts    # SWR hooks: useLive(), useHotspot(id), useHistory(id, hours), ...
```

Rules:
- **No component over ~150 lines.** v1's single 1,278-line file is split up.
- **All API calls go through `lib/api.ts`.** No `fetch` inside components.
- **All level colours/labels come from `lib/levels.ts`.**
- **Times are shown in IST.** Use `Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ... })`.

### `lib/levels.ts` (the UI's single source for levels)

```ts
export type Level = "low" | "normal" | "high" | "heavy"

export const LEVELS: Record<Level, { label: string; description: string; color: string }> = {
  low:    { label: "Low",    description: "Free flowing",  color: "#22c55e" },
  normal: { label: "Normal", description: "Moderate",      color: "#facc15" },
  high:   { label: "High",   description: "Slow",          color: "#dc2626" },
  heavy:  { label: "Heavy",  description: "Jammed",        color: "#991b1b" },
}
```

### `lib/api.ts` pattern

```ts
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"

/** Error thrown when the API answers with {"error": {...}}. */
export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message)
  }
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`)
  const body = await response.json()
  if (!response.ok) {
    throw new ApiError(body?.error?.code ?? "UNKNOWN", body?.error?.message ?? "Request failed", response.status)
  }
  return body as T
}

export const getLive = () => getJson<LiveResponse>("/api/traffic/live")
export const getHotspot = (id: string) => getJson<HotspotResponse>(`/api/hotspots/${id}`)
```

### SWR refresh intervals

| Data | Refresh |
|---|---|
| health | 60 s |
| live, hotspot latest | 60 s (data changes every 30 min, but checking is cheap) |
| history, pattern | 10 min |
| forecast, model, accuracy | 30 min |

## 5. Libraries

| Library | Use | Note |
|---|---|---|
| `swr` | Data fetching + auto refresh | **new** |
| `leaflet`, `react-leaflet` | Map | **new**; import CSS `leaflet/dist/leaflet.css` |
| `recharts` | Charts | kept |
| shadcn/ui + Tailwind 4 | UI | kept; delete unused components in Phase 8 |
| `framer-motion` | Small animations | kept, use sparingly |

## 6. Accessibility and mobile

- Level is never shown by **colour alone**. Always add the word (LOW / HIGH…).
- Contrast: yellow badges use dark text.
- Everything works at 375 px width; the map is at least 300 px tall on mobile.
- Charts have a short text summary above them (e.g. "Busiest today: 18:00–20:00").
