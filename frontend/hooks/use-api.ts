/**
 * use-api.ts: SWR hooks, one per endpoint, with the refresh intervals from
 * docs/reference/frontend-design.md (live data every minute, history every 10 min).
 *
 * Why it exists: components ask for data with one line and get loading / error /
 * data states, automatic refresh and automatic retries for free.
 */

import useSWR from "swr"
import {
  ApiError,
  getAccuracy,
  getBestTime,
  getCityDay,
  getForecast,
  getHealth,
  getHistory,
  getHotspot,
  getLive,
  getModel,
  getPattern,
} from "@/lib/api"

const LIVE_REFRESH_MS = 60_000 // data changes every 30 min, but checking is cheap
const HISTORY_REFRESH_MS = 600_000
export const PATTERN_WEEKS = 4

/**
 * Retrying can never fix a 400 (bad input), 404 (unknown junction), 409 (not enough
 * data yet) or 422 (bad parameter).
 */
function isWorthRetrying(error: unknown): boolean {
  return !(error instanceof ApiError && [400, 404, 409, 422].includes(error.status))
}

export const useHealth = () => useSWR("health", getHealth, { refreshInterval: LIVE_REFRESH_MS })

export const useLive = () => useSWR("live", getLive, { refreshInterval: LIVE_REFRESH_MS })

/** The city average for each half hour today, and the usual for this weekday. */
export const useCityDay = () => useSWR("city-day", getCityDay, { refreshInterval: LIVE_REFRESH_MS })

export const useHotspot = (id: string) =>
  useSWR(["hotspot", id], () => getHotspot(id), {
    refreshInterval: LIVE_REFRESH_MS,
    shouldRetryOnError: isWorthRetrying,
  })

export const useHistory = (id: string, hours: number) =>
  useSWR(["history", id, hours], () => getHistory(id, hours), {
    refreshInterval: HISTORY_REFRESH_MS,
    shouldRetryOnError: isWorthRetrying,
  })

export const usePattern = (id: string) =>
  useSWR(["pattern", id, PATTERN_WEEKS], () => getPattern(id, PATTERN_WEEKS), {
    refreshInterval: HISTORY_REFRESH_MS,
    shouldRetryOnError: isWorthRetrying,
  })

/** One junction's forecast for one IST date (null = not known yet: no request). */
export const useForecast = (id: string, date: string | null) =>
  useSWR(date ? ["forecast", id, date] : null, () => getForecast(id, date as string), {
    refreshInterval: HISTORY_REFRESH_MS,
    shouldRetryOnError: isWorthRetrying,
  })

/** Best time to pass 1-3 junctions; no request until at least one is chosen. */
export const useBestTime = (ids: string[], date: string, from: string, to: string) =>
  useSWR(ids.length > 0 ? ["best-time", ids.join(","), date, from, to] : null, () => getBestTime(ids, date, from, to), {
    shouldRetryOnError: isWorthRetrying,
  })

export const useModel = () => useSWR("model", getModel, { refreshInterval: HISTORY_REFRESH_MS })

export const useAccuracy = (days: number) =>
  useSWR(["accuracy", days], () => getAccuracy(days), { refreshInterval: HISTORY_REFRESH_MS })
