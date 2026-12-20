/**
 * api.ts: the ONLY place the website talks to the backend. One small typed
 * function per endpoint; components never call fetch themselves.
 *
 * Why it exists: errors are turned into one ApiError type here, so every
 * component can show the same honest "Service unavailable" message.
 */

import type {
  CityDayResponse,
  AccuracyResponse,
  ApiErrorBody,
  BestTimeResponse,
  ForecastResponse,
  HealthResponse,
  ModelResponse,
  HistoryResponse,
  HotspotResponse,
  LiveResponse,
  PatternResponse,
} from "@/lib/types"

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "" // "" = this site, see rewrites in next.config.mjs

/** Error thrown when the API is unreachable or answers with {"error": {...}}. */
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number, // 0 = the server could not be reached at all
  ) {
    super(message)
  }
}

/** Fetch without throwing a bare TypeError when the server is down. */
async function fetchOrThrow(url: string): Promise<Response> {
  try {
    return await fetch(url)
  } catch {
    throw new ApiError("NETWORK_ERROR", "The TrafficFlow server could not be reached.", 0)
  }
}

/** Read the body as JSON; a proxy error page (HTML) gives null instead of a crash. */
async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return null
  }
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetchOrThrow(`${API_URL}${path}`)
  const body = await readJson(response)
  if (!response.ok) {
    const error = (body as ApiErrorBody | null)?.error
    throw new ApiError(error?.code ?? "UNKNOWN", error?.message ?? "Request failed", response.status)
  }
  return body as T
}

const encode = encodeURIComponent

export const getHealth = () => getJson<HealthResponse>("/api/health")
export const getLive = () => getJson<LiveResponse>("/api/traffic/live")
export const getCityDay = () => getJson<CityDayResponse>("/api/traffic/city/day")
export const getHotspot = (id: string) => getJson<HotspotResponse>(`/api/hotspots/${encode(id)}`)
export const getHistory = (id: string, hours: number) =>
  getJson<HistoryResponse>(`/api/traffic/${encode(id)}/history?hours=${hours}`)
export const getPattern = (id: string, weeks: number) =>
  getJson<PatternResponse>(`/api/traffic/${encode(id)}/pattern?weeks=${weeks}`)
export const getForecast = (id: string, date: string) =>
  getJson<ForecastResponse>(`/api/forecast/${encode(id)}?date=${date}`)
export const getBestTime = (ids: string[], date: string, from: string, to: string) =>
  getJson<BestTimeResponse>(
    `/api/forecast/best-time?hotspots=${ids.map(encode).join(",")}&date=${date}&from=${from}&to=${to}`,
  )
export const getModel = () => getJson<ModelResponse>("/api/model")
export const getAccuracy = (days: number) => getJson<AccuracyResponse>(`/api/model/accuracy?days=${days}`)
