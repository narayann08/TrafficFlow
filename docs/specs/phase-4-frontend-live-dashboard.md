# Phase 4: Frontend Rebuild (live dashboard)

> **Goal:** Replace v1's single 1,278-line dashboard with a small, multi-page website that shows **only real data**. It has a live map and ranked list, a page per junction with history and the typical-week heatmap, a real health badge, honest "collecting data" placeholders where forecasts will go, and the required attributions.

| | |
|---|---|
| **Effort** | 4–5 days |
| **Needs** | Phase 3 |
| **Unlocks** | Phase 6 (adds forecasts and the planner to these pages) |

---

## 1. Why this phase matters

This is what users actually see. v1 looked polished but showed invented numbers. v2 must look just as good, and **every number on screen must come from the API**. It's also built while the collector gathers the 14 days needed for ML, so no time is wasted.

## 2. Prerequisites

- Phase 3 API running locally (`http://localhost:8000`) with real data in `trafficflow` or `trafficflow_dev`.
- Read [reference/frontend-design.md](../reference/frontend-design.md) fully.

## 3. Deliverables

| Path | Description |
|---|---|
| `frontend/lib/types.ts` | TS types mirroring [api.md](../reference/api.md) |
| `frontend/lib/api.ts` | `getHealth`, `getLive`, `getHotspots`, `getHotspot`, `getHistory`, `getPattern` + `ApiError` |
| `frontend/lib/levels.ts` | Level labels, colours, descriptions |
| `frontend/lib/format.ts` | `formatIstTime`, `minutesAgo`, `formatSpeed` |
| `frontend/hooks/use-api.ts` | SWR hooks with refresh intervals |
| `frontend/components/...` | Layout, brand, traffic, map, charts and states components ([structure](../reference/frontend-design.md#4-code-structure)) |
| `frontend/app/page.tsx` | Live page |
| `frontend/app/hotspots/[id]/page.tsx` | Junction page |
| `frontend/app/about/page.tsx` | About page |
| Deleted: `frontend/components/traffic-dashboard.tsx` | The v1 component |

---

## 4. Steps

### Step 1: Install libraries

```powershell
cd frontend
npm install swr leaflet react-leaflet
npm install -D @types/leaflet
```

Use `react-leaflet` v5 or newer, which supports React 19.

### Step 2: The `lib/` layer (do this first)

1. `types.ts`: copy each JSON shape from [api.md](../reference/api.md) into a TypeScript type (`HealthResponse`, `LiveResponse`, `LiveHotspot`, `HotspotResponse`, `HistoryResponse`, `PatternResponse`). Use `type Level = "low" | "normal" | "high" | "heavy"`. **No `any`.**
2. `api.ts`: the pattern from [frontend-design.md](../reference/frontend-design.md#libapits-pattern). One small function per endpoint.
3. `levels.ts`: the `LEVELS` table from [frontend-design.md](../reference/frontend-design.md#liblevelsts-the-uis-single-source-for-levels).
4. `format.ts`: always format times in IST:

   ```ts
   const IST_TIME = new Intl.DateTimeFormat("en-IN", {
     timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false,
   })

   /** "2027-01-20T12:30:00Z" -> "18:00" (Indian time). */
   export function formatIstTime(isoUtc: string): string {
     return IST_TIME.format(new Date(isoUtc))
   }

   /** Whole minutes between an ISO time and now. */
   export function minutesAgo(isoUtc: string, now: Date = new Date()): number {
     return Math.max(0, Math.round((now.getTime() - new Date(isoUtc).getTime()) / 60_000))
   }
   ```

5. `hooks/use-api.ts`:

   ```ts
   import useSWR from "swr"
   import { getHealth, getLive, getHistory } from "@/lib/api"

   export const useHealth = () => useSWR("health", getHealth, { refreshInterval: 60_000 })
   export const useLive = () => useSWR("live", getLive, { refreshInterval: 60_000 })
   export const useHistory = (id: string, hours: number) =>
     useSWR(["history", id, hours], () => getHistory(id, hours), { refreshInterval: 600_000 })
   ```

### Step 3: Layout, brand and health badge

1. Move `TrafficLightLogo` and `MiniTrafficLightLogo` from the old dashboard into `components/brand/traffic-light-logo.tsx`.
2. `site-header.tsx`: logo + nav (Live, Plan, How it works, About) + `HealthBadge`. **Plan** and **How it works** can show a "coming soon" page until Phase 6.
3. `health-badge.tsx`: implement the rules table in [frontend-design.md](../reference/frontend-design.md#shared-layout). This replaces v1's always-green badge.
4. `site-footer.tsx`: team names (from v1's footer) + **required attribution**:
   "Traffic data © TomTom · Weather data by Open-Meteo.com (CC BY 4.0) · Map © OpenStreetMap contributors · Forecasts are estimates. Don't use this app while driving."
5. `app/layout.tsx`: keep the fonts (Space Grotesk, JetBrains Mono, Bebas Neue) and dark theme; render header + footer around `children`.

### Step 4: Live page (`/`)

Components: `CitySummary`, `TrafficMap`, `HotspotList`. See the [wireframe](../reference/frontend-design.md#-live).

**Map: Leaflet must only run in the browser:**

```tsx
// components/map/traffic-map.tsx
"use client"
import dynamic from "next/dynamic"
import type { LiveHotspot } from "@/lib/types"

/** Leaflet uses `window`, so load the real map only in the browser. */
const TrafficMapInner = dynamic(() => import("./traffic-map-inner"), {
  ssr: false,
  loading: () => <div className="h-[420px] animate-pulse rounded-xl bg-muted" />,
})

export function TrafficMap({ hotspots }: { hotspots: LiveHotspot[] }) {
  return <TrafficMapInner hotspots={hotspots} />
}
```

```tsx
// components/map/traffic-map-inner.tsx
"use client"
import "leaflet/dist/leaflet.css"
import Link from "next/link"
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet"
import { LEVELS } from "@/lib/levels"
import type { LiveHotspot } from "@/lib/types"

const AHMEDABAD_CENTRE: [number, number] = [23.0225, 72.5714]

export default function TrafficMapInner({ hotspots }: { hotspots: LiveHotspot[] }) {
  return (
    <MapContainer center={AHMEDABAD_CENTRE} zoom={12} className="h-[420px] w-full rounded-xl">
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution="&copy; OpenStreetMap contributors"
      />
      {hotspots.map((hotspot) => (
        // CircleMarker needs no image files (Leaflet's default pin images break in bundlers)
        <CircleMarker
          key={hotspot.id}
          center={[hotspot.lat, hotspot.lon]}
          radius={10}
          pathOptions={{ color: LEVELS[hotspot.level].color, fillOpacity: hotspot.is_stale ? 0.3 : 0.8 }}
        >
          <Popup>
            <strong>{hotspot.name}</strong><br />
            {LEVELS[hotspot.level].label}: {hotspot.current_speed_kmph} / {hotspot.free_flow_speed_kmph} km/h<br />
            <Link href={`/hotspots/${hotspot.id}`}>Details →</Link>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
```

`HotspotList`: one row per hotspot in API order (already worst first). Each row shows the name, `LevelBadge`, "18 / 42 km/h", "+2.0 min" and "updated 7 min ago", and links to `/hotspots/[id]`.

### Step 5: Junction page (`/hotspots/[id]`)

| Section | Data | Component |
|---|---|---|
| Live card | `GET /api/hotspots/{id}` | `HotspotLiveCard` |
| Today / last 7 days | `GET /api/traffic/{id}/history?hours=24` or `168` (toggle) | `HistoryChart` (Recharts `LineChart`; y = ratio 0–1 shown as %, plus coloured background bands for the 4 levels) |
| Typical week | `GET /api/traffic/{id}/pattern?weeks=4` | `PatternHeatmap` |
| Forecast | Not yet. Show `CollectingDataCard` with `health.data.days_collected` / `min_training_days` | `CollectingDataCard` |

**`PatternHeatmap`** is a simple CSS grid, no chart library: 7 rows (Mon–Sun) × 24 columns (hours). Each cell is coloured with the level colour at an opacity based on the ratio, with a tooltip like "Mon 09:00 · avg 52% · 8 samples". Fade cells with `samples < 3`. Add an hour axis (0, 6, 12, 18) and day labels.

### Step 6: About page

Use the "About" content in [frontend-design.md](../reference/frontend-design.md#1-pages): what the project is, team, data sources with licences, how often data updates, and the limitations link (later `/model`).

### Step 7: Delete v1 code and check types

1. Delete `components/traffic-dashboard.tsx`.
2. Make sure `ignoreBuildErrors` is gone (Phase 0) and **`npx tsc --noEmit` passes with zero errors**.
3. Search the frontend for leftovers. Each search must find nothing:

   ```powershell
   Get-ChildItem -Recurse -Include *.ts,*.tsx app,components,lib,hooks |
     Select-String -Pattern "HISTORICAL_DATA|Simulated|: 85|: 92|System Online"
   ```

   (Or use your editor's search across the `frontend/` folder.)

> **Carried over from Phase 0:** after `ignoreBuildErrors` was removed, `npx tsc --noEmit` already passed. `npm run lint` still reported **6 errors and 2 warnings, all in `traffic-dashboard.tsx`**: 4 × `no-explicit-any`, 1 × setState inside an effect, 1 × `prefer-const`, 2 × unused `e`. Deleting the file clears them. The only other lint finding is 1 warning in `hooks/use-toast.ts` (`actionTypes` only used as a type, shadcn boilerplate).

### Step 8: States and mobile

- Every data component handles **loading / error / empty / stale** ([table](../reference/frontend-design.md#2-states-every-data-component-must-handle)).
- Test with the backend **stopped**: the site must show "Service unavailable" and retry buttons, never invented numbers.
- Check at 375 px width (Chrome DevTools device mode): the list goes under the map, and charts stay readable.

---

## 5. Definition of Done

- [ ] `/`, `/hotspots/[id]` and `/about` work against the real API.
- [ ] The health badge reflects `/api/health` (green / amber / red), refreshed every 60 s.
- [ ] Map markers and list colours come from `lib/levels.ts`; levels are always shown as text as well.
- [ ] The forecast area shows "Collecting data: X of 14 days" from the API (no fake forecast).
- [ ] Footer shows all three attributions + disclaimer.
- [ ] `traffic-dashboard.tsx` is deleted; no hard-coded metrics anywhere (search above finds nothing).
- [ ] `npm run lint`, `npx tsc --noEmit` and `npm run build` all pass.
- [ ] With the backend stopped, the UI shows errors gracefully (no crash, no fake data).
- [ ] Looks right on a 375 px wide screen.

## 6. How to verify

```powershell
# terminal 1
cd backend; .\.venv\Scripts\Activate.ps1; uvicorn app.main:app --reload
# terminal 2
cd frontend; npm run dev
# open http://localhost:3000
```

Compare 2–3 hotspots on the website with the raw JSON at `http://localhost:8000/api/traffic/live`. The numbers must match exactly.

## 7. Common pitfalls

| Problem | Fix |
|---|---|
| `window is not defined` during build | Leaflet was imported in a server component. Only import it inside `traffic-map-inner.tsx`, loaded with `dynamic(..., { ssr: false })`. |
| Map is grey / tiles misplaced | `leaflet/dist/leaflet.css` not imported, or the container has no height. |
| Times are 5.5 hours off | Formatting without `timeZone: "Asia/Kolkata"`. Use `lib/format.ts` everywhere. |
| CORS error in the browser console | Add `http://localhost:3000` to `CORS_ORIGINS` in `backend/.env` and restart uvicorn. |
| Hydration mismatch warnings | Don't render `Date.now()`-based text ("7 min ago") on the server. Render it in client components only. |
| Page breaks when a hotspot has no readings | `latest` can be `null`; show the empty state. |

## 8. Explain it in 3 sentences

> The new website is split into small components and pages, and every number it shows comes from our API through one typed `api.ts` file, with SWR refreshing the data every minute. The live page has a map of Ahmedabad with coloured junction markers and a list sorted worst first, and each junction page shows its recent history and a "typical week" heatmap. Where forecasts will appear, the site honestly says how many days of data we've collected so far, and a real health badge shows whether the data is fresh.
