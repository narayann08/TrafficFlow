/**
 * fake-api.ts: made-up API answers for the page tests, typed with the same types as
 * the website, so a changed answer that is not changed here fails the type check.
 *
 * The clock is always Wednesday 23 December 2026, 2:40 pm in Ahmedabad. Every day is
 * the same: free roads, except slow from 6 to 8 pm.
 */

import type { Page, Route } from "@playwright/test"
import { levelOf } from "../../lib/levels"
import type {
  AccuracyResponse,
  BestTimeOption,
  BestTimeResponse,
  CityDayResponse,
  ForecastResponse,
  HealthResponse,
  HistoryResponse,
  HotspotResponse,
  LiveHotspot,
  LiveResponse,
  ModelResponse,
  ModelStatus,
  PatternResponse,
} from "../../lib/types"

export const NOW = new Date("2026-12-23T09:10:00Z")
const TODAY = "2026-12-23"
const SLOT = "2026-12-23T09:00:00Z"
const FETCHED = "2026-12-23T09:08:00Z"
const MIDNIGHT = Date.parse("2026-12-22T18:30:00Z")
export const NOTE = "Slow for part of 6–8 pm on 5 of the last 7 weekdays. Allow extra time then."

const time = (slot: number) => `${String(Math.floor(slot / 2)).padStart(2, "0")}:${slot % 2 ? "30" : "00"}`
const usualRatio = (slot: number) => (slot >= 36 && slot < 40 ? 0.5 : 0.9)
const slotTime = (slot: number, dayStart = MIDNIGHT) => new Date(dayStart + slot * 1_800_000).toISOString()

/** Slowest first, as the API sends them. The names are real, the figures are not. */
const JUNCTIONS: LiveHotspot[] = (
  [
    ["iskcon-cross-roads", "ISKCON Cross Roads", "ઇસ્કોન ચાર રસ્તા", "SG Highway", 23.0273, 72.507, 0.31],
    ["paldi-cross-roads", "Paldi Cross Roads", "પાલડી ચાર રસ્તા", "Paldi", 23.0126, 72.5611, 0.52],
    ["shivranjani-cross-roads", "Shivranjani Cross Roads", "શિવરંજની ચાર રસ્તા", "Satellite", 23.0229, 72.5311, 0.68],
    ["income-tax-circle", "Income Tax Circle", "ઇન્કમટેક્સ સર્કલ", "Ashram Road", 23.0436, 72.5706, 0.74],
    ["thaltej-cross-roads", "Thaltej Cross Roads", "થલતેજ ચાર રસ્તા", "Thaltej", 23.0504, 72.5177, 0.88],
    ["narol-cross-roads", "Narol Cross Roads", "નારોલ ચાર રસ્તા", "Narol", 22.9735, 72.5868, 0.93],
    ["naroda-patiya-circle", "Naroda Patiya Circle", "નરોડા પાટિયા સર્કલ", "Naroda", 23.0716, 72.6573, 0.95],
    ["airport-circle", "Airport Circle", "એરપોર્ટ સર્કલ", "Hansol", 23.0716, 72.6195, 0.97],
  ] as const
).map(([id, name, name_gu, area, lat, lon, ratio]) => ({
  id,
  name,
  name_gu,
  area,
  lat,
  lon,
  slot_time: SLOT,
  local_time: "14:30",
  fetched_at: FETCHED,
  congestion_ratio: ratio,
  slowest_ratio: ratio - 0.1,
  level: levelOf(ratio),
  road_closure: false,
  is_stale: false,
}))

const STATUS: ModelStatus = { method: "baseline", model_version: null, model_name: null, trained_at: null, days_of_data: 15 }

const live: LiveResponse = {
  updated_at: SLOT,
  fetched_at: FETCHED,
  city: { name: "Ahmedabad", average_ratio: 0.75, level: "normal", hotspots_reporting: JUNCTIONS.length },
  weather: { temperature_c: 27, rain_mm: 0, weather_code: 0 },
  hotspots: JUNCTIONS,
}

const health: HealthResponse = {
  status: "ok",
  time: NOW.toISOString(),
  db: "connected",
  data: {
    last_slot_time: SLOT,
    last_fetched_at: FETCHED,
    minutes_since_last_reading: 10,
    is_fresh: true,
    days_collected: 15,
    min_training_days: 14,
    active_hotspots: JUNCTIONS.length,
  },
  model: STATUS,
}

const cityDay: CityDayResponse = {
  date: TODAY,
  day_of_week: 2,
  special_day: null,
  usual_days: 2,
  today: Array.from({ length: 30 }, (_, slot) => ({
    slot_time: slotTime(slot),
    local_time: time(slot),
    average_ratio: 0.85,
    level: "low" as const,
    junctions: JUNCTIONS.length,
  })),
  usual: Array.from({ length: 48 }, (_, slot) => ({ local_time: time(slot), average_ratio: usualRatio(slot), level: levelOf(usualRatio(slot)), days: 2 })),
}

const model: ModelResponse = {
  status: "collecting_data",
  method: "baseline",
  days_collected: 15,
  min_training_days: 14,
  champion: null,
  comparison: [],
  feature_importance: [],
  confusion_matrix: [],
  level_thresholds: { low: 0.8, normal: 0.6, high: 0.4, heavy: 0 },
}

/** After a training that the plain average won. */
const trainedModel: ModelResponse = {
  ...model,
  status: "ready",
  champion: {
    version: "2026-12-23-baseline",
    name: "baseline",
    label: "Baseline (historical average)",
    created_at: "2026-12-23T08:00:00Z",
    training_data: { from: "2026-12-13", to: "2026-12-22", days: 9, train_days: 5, test_days: 5, test_windows: 5, rows: 17680, hotspots: 40 },
    notes: "",
  },
  comparison: [
    { name: "baseline", label: "Baseline (historical average)", mae_ratio: 0.047, vs_baseline_pct: 0, windows_beaten: null },
    { name: "gradient_boosting", label: "Gradient Boosting", mae_ratio: 0.046, vs_baseline_pct: 2.3, windows_beaten: 3 },
  ].map((score) => ({ ...score, mae_ratio_std: 0.01, level_accuracy: 0.82, macro_f1: 0.5, per_window: [] })),
  feature_importance: [
    { feature: "minute_of_day", importance: 0.1 },
    { feature: "rain_mm", importance: 0 },
  ],
  confusion_matrix: [
    [90, 10, 0, 0],
    [20, 70, 10, 0],
    [5, 50, 45, 0],
    [1, 2, 7, 0],
  ],
}

const accuracy: AccuracyResponse = {
  days: ["2026-12-21", "2026-12-22"].map((date) => ({
    date,
    model_version: null,
    method: "baseline" as const,
    n_slots: 1920,
    mae_ratio: 0.04,
    level_accuracy: 0.85,
    baseline_mae_ratio: 0.04,
    baseline_level_accuracy: 0.85,
    rush_n_slots: 560,
    rush_level_accuracy: 0.72,
    rush_baseline_level_accuracy: 0.72,
  })),
  summary: {
    days_scored: 2,
    slots_checked: 3840,
    avg_level_accuracy: 0.85,
    avg_baseline_level_accuracy: 0.85,
    avg_rush_level_accuracy: 0.72,
    avg_rush_baseline_level_accuracy: 0.72,
    avg_mae_ratio: 0.04,
    avg_baseline_mae_ratio: 0.04,
  },
}

function history(id: string, hours: number): HistoryResponse {
  const count = hours * 2
  const newest = Date.parse(SLOT)
  return {
    hotspot_id: id,
    hours,
    points: Array.from({ length: count }, (_, index) => {
      const at = newest - (count - 1 - index) * 1_800_000
      const slot = Math.round(((at - MIDNIGHT) / 1_800_000 + 480) % 48)
      return {
        slot_time: new Date(at).toISOString(),
        local_time: time(slot),
        fetched_at: new Date(at + 480_000).toISOString(),
        congestion_ratio: usualRatio(slot),
        level: levelOf(usualRatio(slot)),
      }
    }),
  }
}

function pattern(id: string): PatternResponse {
  const cells = Array.from({ length: 7 * 24 }, (_, index) => {
    const hour = index % 24
    const ratio = usualRatio(hour * 2)
    return { day_of_week: Math.floor(index / 24), hour, average_ratio: ratio, level: levelOf(ratio), samples: 4 }
  })
  return { hotspot_id: id, weeks: 4, days_covered: 14, cells }
}

function forecast(id: string, date: string): ForecastResponse {
  const dayStart = Date.parse(`${date}T00:00:00+05:30`)
  return {
    ...STATUS,
    hotspot_id: id,
    date,
    generated_at: NOW.toISOString(),
    slots: Array.from({ length: 48 }, (_, slot) => ({
      slot_time: slotTime(slot, dayStart),
      local_time: time(slot),
      predicted_ratio: usualRatio(slot),
      level: levelOf(usualRatio(slot)),
      actual_ratio: date === TODAY && slot < 30 ? 0.85 : null,
    })),
    busiest: "6–8 pm",
    hints: [NOTE],
  }
}

function bestTime(ids: string[], date: string, from: string, to: string): BestTimeResponse {
  const options: BestTimeOption[] = Array.from({ length: 48 }, (_, slot) => slot)
    .filter((slot) => time(slot) >= from && time(slot) < to)
    .map((slot) => ({
      local_time: time(slot),
      average_ratio: usualRatio(slot),
      level: levelOf(usualRatio(slot)),
      arrival_minutes: ids.map((_, index) => Math.round((index * 10) / usualRatio(slot))),
    }))
    .sort((a, b) => b.average_ratio - a.average_ratio)
  return { ...STATUS, date, hotspots: ids, distance_km: (ids.length - 1) * 5.1, empty_minutes: ids.map((_, index) => index * 10), options, best: options[0], worst: options[options.length - 1] }
}

/** The answer for one API address, or null if the API has no such page. */
function answer(url: URL): object | null {
  const query = (name: string) => url.searchParams.get(name) ?? ""
  const path = url.pathname.replace(/^\/api/, "")
  const id = path.split("/")[2]
  switch (path) {
    case "/health":
      return health
    case "/traffic/live":
      return live
    case "/traffic/city/day":
      return cityDay
    case "/model":
      return model
    case "/model/accuracy":
      return accuracy
    case "/forecast/best-time":
      return bestTime(query("hotspots").split(","), query("date"), query("from"), query("to"))
  }
  const junction = JUNCTIONS.find((hotspot) => hotspot.id === id)
  if (!junction) return null
  if (path === `/hotspots/${id}`) return { hotspot: junction, latest: junction } satisfies HotspotResponse
  if (path === `/traffic/${id}/history`) return history(id, Number(query("hours")))
  if (path === `/traffic/${id}/pattern`) return pattern(id)
  if (path === `/forecast/${id}`) return forecast(id, query("date"))
  return null
}

const json = (route: Route, status: number, body: object) =>
  route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) })

/**
 * Fixes the clock and answers every API request. Requests to other sites (the map)
 * are refused, so the tests need no internet. `server.isDown = true` turns the API off,
 * `server.isTrained = true` answers as after the first training, and `server.delayMs`
 * makes every answer slow.
 */
export async function fakeApi(page: Page): Promise<{ isDown: boolean; isTrained: boolean; delayMs: number }> {
  const server = { isDown: false, isTrained: false, delayMs: 0 }
  await page.clock.setFixedTime(NOW)
  await page.route(
    (url) => url.hostname !== "localhost",
    (route) => route.abort(),
  )
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    async (route) => {
      if (server.isDown) return route.abort()
      if (server.delayMs) await new Promise((resolve) => setTimeout(resolve, server.delayMs))
      const url = new URL(route.request().url())
      const body = server.isTrained && url.pathname === "/api/model" ? trainedModel : answer(url)
      if (body) return json(route, 200, body)
      return json(route, 404, { error: { code: "NOT_FOUND", message: "Unknown junction." } })
    },
  )
  return server
}
