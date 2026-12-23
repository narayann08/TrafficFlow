/**
 * use-api.ts: SWR hooks, one per endpoint, with the refresh intervals from
 * docs/reference/frontend-design.md (live data every minute, history every 10 min).
 *
 * Why it exists: components ask for data with one line and get loading / error /
 * data states, automatic refresh and automatic retries for free.
 */

import useSWR, { type SWRConfiguration } from "swr"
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
const FIRST_RETRY_MS = 5_000
const HISTORY_REFRESH_MS = 600_000
const FORECAST_REFRESH_MS = 1_800_000 // forecasts & model cards change slowly (30 min)
const ACCURACY_REFRESH_MS = 3_600_000 // daily accuracy scores change once a night (60 min)
export const PATTERN_WEEKS = 4

/**
 * After an error: ask again after 5 seconds, then every minute, as the error card says.
 * SWR's own rule doubles the wait each time, up to half an hour.
 */
const onErrorRetry: SWRConfiguration["onErrorRetry"] = (_error, _key, _config, revalidate, options) => {
  setTimeout(() => revalidate(options), options.retryCount === 1 ? FIRST_RETRY_MS : LIVE_REFRESH_MS)
}

/**
 * Retrying can never fix a 400 (bad input), 404 (unknown junction), 409 (not enough
 * data yet) or 422 (bad parameter).
 */
function isWorthRetrying(error: unknown): boolean {
  return !(error instanceof ApiError && [400, 404, 409, 422].includes(error.status))
}

export const useHealth = () => useSWR("health", getHealth, { refreshInterval: LIVE_REFRESH_MS, onErrorRetry })

export const useLive = () => useSWR("live", getLive, { refreshInterval: LIVE_REFRESH_MS, onErrorRetry })

/** The city average for each half hour today, and the usual for this weekday. */
export const useCityDay = () => useSWR("city-day", getCityDay, { refreshInterval: LIVE_REFRESH_MS, onErrorRetry })

export const useHotspot = (id: string) =>
  useSWR(["hotspot", id], () => getHotspot(id), {
    refreshInterval: LIVE_REFRESH_MS,
    shouldRetryOnError: isWorthRetrying,
    onErrorRetry,
  })

export const useHistory = (id: string, hours: number) =>
  useSWR(["history", id, hours], () => getHistory(id, hours), {
    refreshInterval: HISTORY_REFRESH_MS,
    shouldRetryOnError: isWorthRetrying,
    onErrorRetry,
  })

export const usePattern = (id: string) =>
  useSWR(["pattern", id, PATTERN_WEEKS], () => getPattern(id, PATTERN_WEEKS), {
    refreshInterval: HISTORY_REFRESH_MS,
    revalidateOnFocus: false,
    shouldRetryOnError: isWorthRetrying,
    onErrorRetry,
  })

/** One junction's forecast for one IST date (null = not known yet: no request). */
export const useForecast = (id: string, date: string | null) =>
  useSWR(date ? ["forecast", id, date] : null, () => getForecast(id, date as string), {
    refreshInterval: FORECAST_REFRESH_MS,
    revalidateOnFocus: false,
    shouldRetryOnError: isWorthRetrying,
    onErrorRetry,
  })

/** Best time to pass 1-3 junctions; no request until at least one is chosen. */
export const useBestTime = (ids: string[], date: string, from: string, to: string) =>
  useSWR(ids.length > 0 ? ["best-time", ids.join(","), date, from, to] : null, () => getBestTime(ids, date, from, to), {
    revalidateOnFocus: false,
    shouldRetryOnError: isWorthRetrying,
    onErrorRetry,
  })

export const useModel = () =>
  useSWR("model", getModel, {
    refreshInterval: FORECAST_REFRESH_MS,
    revalidateOnFocus: false,
    onErrorRetry,
  })

export const useAccuracy = (days: number) =>
  useSWR(["accuracy", days], () => getAccuracy(days), {
    refreshInterval: ACCURACY_REFRESH_MS,
    revalidateOnFocus: false,
    onErrorRetry,
  })
