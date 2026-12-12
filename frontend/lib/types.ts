/**
 * types.ts: TypeScript shapes of every API answer the website uses.
 *
 * Why it exists: the compiler then checks that components only read fields the
 * API really sends. Field names mirror docs/reference/api.md and backend/app/schemas.py.
 * Timestamps are ISO-8601 strings in UTC ("2027-01-20T12:30:00Z").
 */

export type Level = "low" | "normal" | "high" | "heavy"

export interface Hotspot {
  id: string
  name: string
  area: string
  road: string
  lat: number
  lon: number
}

/** One TomTom reading for one junction (the newest one in /live and /hotspots/{id}). */
export interface LatestReading {
  slot_time: string
  local_time: string // "HH:MM" in IST
  current_speed_kmph: number
  free_flow_speed_kmph: number
  congestion_ratio: number
  level: Level
  delay_min: number
  confidence: number
  road_closure: boolean
  is_stale: boolean
}

export interface DataStatus {
  last_slot_time: string | null
  minutes_since_last_reading: number | null
  is_fresh: boolean
  days_collected: number
  min_training_days: number
  active_hotspots: number
}

export interface HealthResponse {
  status: "ok" | "degraded" | "down"
  time: string
  db: "connected" | "unreachable"
  data?: DataStatus | null // left out when the database is down
}

export interface LiveHotspot extends LatestReading {
  id: string
  name: string
  area: string
  lat: number
  lon: number
}

export interface CitySummary {
  name: string
  average_ratio: number | null // null when no junction has fresh data
  level: Level | null
  hotspots_reporting: number
}

export interface LiveWeather {
  temperature_c: number
  rain_mm: number
  weather_code: number // WMO code from Open-Meteo
}

export interface LiveResponse {
  updated_at: string | null // newest slot_time; null before the first collection
  city: CitySummary
  weather: LiveWeather | null
  hotspots: LiveHotspot[] // worst first
}

export interface HotspotResponse {
  hotspot: Hotspot
  latest: LatestReading | null // null until the first reading is collected
}

export interface HistoryPoint {
  slot_time: string
  local_time: string
  congestion_ratio: number
  level: Level
  current_speed_kmph: number
  free_flow_speed_kmph: number
}

export interface HistoryResponse {
  hotspot_id: string
  hours: number
  points: HistoryPoint[] // oldest first; missing slots are absent
}

export interface PatternCell {
  day_of_week: number // 0 = Monday ... 6 = Sunday (IST)
  hour: number // 0-23 (IST)
  average_ratio: number
  level: Level
  samples: number
}

export interface PatternResponse {
  hotspot_id: string
  weeks: number
  days_covered: number
  cells: PatternCell[] // cells without data are left out
}

/** The body of every API error: {"error": {"code", "message"}}. */
export interface ApiErrorBody {
  error?: { code?: string; message?: string }
}
