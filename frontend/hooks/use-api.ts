/**
 * use-api.ts: SWR hooks, one per endpoint, with the refresh intervals from
 * docs/reference/frontend-design.md (live data every minute, history every 10 min).
 *
 * Why it exists: components ask for data with one line and get loading / error /
 * data states, automatic refresh and automatic retries for free.
 */

import useSWR from "swr"
import { ApiError, getHealth, getHistory, getHotspot, getLive, getPattern } from "@/lib/api"

const LIVE_REFRESH_MS = 60_000 // data changes every 30 min, but checking is cheap
const HISTORY_REFRESH_MS = 600_000
export const PATTERN_WEEKS = 4

/** Retrying a 404 (unknown junction) or 422 (bad parameter) can never succeed. */
function isWorthRetrying(error: unknown): boolean {
  return !(error instanceof ApiError && (error.status === 404 || error.status === 422))
}

export const useHealth = () => useSWR("health", getHealth, { refreshInterval: LIVE_REFRESH_MS })

export const useLive = () => useSWR("live", getLive, { refreshInterval: LIVE_REFRESH_MS })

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
