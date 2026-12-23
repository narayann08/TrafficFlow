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
  name_gu: string // the same name in Gujarati letters
  area: string
  lat: number
  lon: number
}

/** The newest reading of one junction. Ratios compare with an empty road (1 = empty). */
export interface LatestReading {
  slot_time: string // start of the half hour it belongs to: for logic, not for display
  local_time: string // slot_time as "HH:MM" in IST
  fetched_at: string // when it was really taken: the time to show people
  congestion_ratio: number // travel time on the roads here when empty / now
  slowest_ratio: number // only the slowest quarter of the roads here
  level: Level
  road_closure: boolean // part of a road here is closed
  is_stale: boolean
}

export interface DataStatus {
  last_slot_time: string | null
  last_fetched_at: string | null // when the newest reading was really taken
  minutes_since_last_reading: number | null
  is_fresh: boolean
  days_collected: number
  min_training_days: number
  active_hotspots: number
}

/** Which forecaster is in use: a trained ML model, or the historical-average baseline. */
export interface ModelStatus {
  method: "model" | "baseline" | "none" // none = fewer than 3 days of data
  model_version: string | null
  model_name: string | null // e.g. "Gradient Boosting"
  trained_at: string | null
  days_of_data: number
}

export interface HealthResponse {
  status: "ok" | "degraded" | "down"
  time: string
  db: "connected" | "unreachable"
  data?: DataStatus | null // left out when the database is down
  model?: ModelStatus | null
}

export interface LiveHotspot extends LatestReading {
  id: string
  name: string
  name_gu: string // the same name in Gujarati letters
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
  fetched_at: string | null // when the newest reading was really taken
  city: CitySummary
  weather: LiveWeather | null
  hotspots: LiveHotspot[] // worst first
}

export interface HotspotResponse {
  hotspot: Hotspot
  latest: LatestReading | null // null until the first reading is collected
}

export interface CitySlot {
  slot_time: string
  local_time: string // "HH:MM" in IST
  average_ratio: number // over the junctions read in this slot
  level: Level
  junctions: number
}

export interface UsualCitySlot {
  local_time: string // "HH:MM" in IST
  average_ratio: number
  level: Level
  days: number // earlier same weekdays with this half hour
}

/** GET /api/traffic/city/day: today's city curve and the usual for this weekday. */
export interface CityDayResponse {
  date: string // today in IST, YYYY-MM-DD
  day_of_week: number // 0 = Monday ... 6 = Sunday
  special_day: string | null // today's holiday or local event, left out of the usual
  usual_days: number // earlier ordinary same weekdays behind the usual (0 = none yet)
  today: CitySlot[] // oldest first
  usual: UsualCitySlot[] // by time of day
}

export interface HistoryPoint {
  slot_time: string
  local_time: string
  fetched_at: string // when it was really taken
  congestion_ratio: number
  level: Level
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

export interface ForecastSlot {
  slot_time: string
  local_time: string // "HH:MM" in IST
  predicted_ratio: number
  level: Level // of the predicted ratio
  actual_ratio: number | null // the reading, once that slot has been collected
}

export interface ForecastResponse extends ModelStatus {
  hotspot_id: string
  date: string // IST date, YYYY-MM-DD
  generated_at: string
  slots: ForecastSlot[] // 48, from 00:00 IST
  busiest: string | null // the busiest 2-hour window, "6–8 pm"; null = free flow all day
  hints: string[]
}

export interface BestTimeOption {
  local_time: string // start of a 30-minute slot, IST
  average_ratio: number // the route's time on empty roads / its time when leaving now
  level: Level
  arrival_minutes: number[] // until each junction; the last one is the whole trip (estimated)
}

export interface BestTimeResponse extends ModelStatus {
  date: string
  hotspots: string[] // in route order
  distance_km: number // by road, from the first junction to the last
  empty_minutes: number[] // until each junction on empty roads
  options: BestTimeOption[] // best (freest) first
  best: BestTimeOption
  worst: BestTimeOption
}

/** One test window: the model learned only from the days before `from`. */
export interface WindowScore {
  from: string
  to: string
  mae_ratio: number
  level_accuracy: number
  macro_f1: number
}

/** Averages over the test windows. */
export interface ModelScore {
  name: string
  label: string
  mae_ratio: number
  mae_ratio_std: number // spread of the error between windows
  level_accuracy: number // 0-1
  macro_f1: number
  vs_baseline_pct: number // how much lower the average error is than the baseline's
  windows_beaten: number | null // windows with a lower error than the baseline (null for the baseline)
  per_window: WindowScore[]
}

export interface FeatureImportance {
  feature: string
  importance: number
}

export interface Champion {
  version: string
  name: string
  label: string
  created_at: string
  training_data: {
    from: string
    to: string
    days: number
    train_days: number // days before the first test window
    test_days: number
    test_windows: number
    days_by_type?: Record<string, number> | null
    rows: number
    hotspots: number
  }
  notes: string
}

export interface ModelResponse {
  status: "ready" | "collecting_data"
  method: ModelStatus["method"]
  days_collected: number
  min_training_days: number
  champion: Champion | null
  comparison: ModelScore[]
  feature_importance: FeatureImportance[] // most important first
  confusion_matrix: number[][] // rows = real level, columns = predicted (low..heavy)
  level_thresholds: Record<Level, number>
}

export interface AccuracyDay {
  date: string
  model_version: string | null
  method: "model" | "baseline"
  n_slots: number
  mae_ratio: number
  level_accuracy: number
  macro_f1?: number | null
  baseline_mae_ratio: number
  baseline_level_accuracy: number
  baseline_macro_f1?: number | null
  rush_n_slots?: number // 8-11 am and 5-9 pm (0 on days scored before this existed)
  rush_level_accuracy?: number | null
  rush_baseline_level_accuracy?: number | null
}

export interface AccuracySummary {
  days_scored: number
  slots_checked?: number
  avg_level_accuracy?: number | null
  avg_baseline_level_accuracy?: number | null
  avg_rush_level_accuracy?: number | null
  avg_rush_baseline_level_accuracy?: number | null
  avg_mae_ratio?: number | null
  avg_baseline_mae_ratio?: number | null
  avg_macro_f1?: number | null
  avg_baseline_macro_f1?: number | null
}

export interface AccuracyResponse {
  days: AccuracyDay[] // oldest first
  summary: AccuracySummary
  first_check_on?: string | null // before any day is scored: the IST date the first check is due
}

/** The body of every API error: {"error": {"code", "message"}}. */
export interface ApiErrorBody {
  error?: { code?: string; message?: string }
}
