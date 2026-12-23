/**
 * forecast-method.ts: one honest sentence on what made a forecast.
 *
 * Why it exists: until a model is trained (and whenever no model beats it), the
 * forecasts are historical averages, and visitors should know that.
 */

import { formatIstDay } from "@/lib/format"
import type { ModelStatus } from "@/lib/types"

/** The forecast is "rough" until this many days of readings: the same bar the ML training uses. */
export const FIRM_FORECAST_DAYS = 14

/** "Rough guide: based on only 6 full days of readings so far." when there is little data, else null. */
export function roughNote(status: ModelStatus): string | null {
  if (status.method === "model" || status.days_of_data >= FIRM_FORECAST_DAYS) return null
  return `Rough guide: based on only ${status.days_of_data} full ${status.days_of_data === 1 ? "day" : "days"} of readings so far.`
}

export function methodNote(status: ModelStatus): string {
  if (status.method === "model" && status.model_name) {
    const trained = status.trained_at ? `, trained ${formatIstDay(status.trained_at)}` : ""
    return `Forecast by the ${status.model_name} model${trained}, with the weather forecast and holidays.`
  }
  if (status.model_version) {
    // a trained "champion" that is the baseline: no ML model beat it by enough
    return "Based on the usual traffic for each half hour. Our forecasting models haven't beaten that by enough yet."
  }
  return "Based on the usual traffic for each half hour so far, and still learning from more days."
}
