/**
 * forecast-method.ts: one honest sentence on what made a forecast.
 *
 * Why it exists: until a model is trained (and whenever no model beats it), the
 * forecasts are historical averages, and visitors should know that.
 */

import { formatIstDay } from "@/lib/format"
import type { ModelStatus } from "@/lib/types"

export function methodNote(status: ModelStatus): string {
  if (status.method === "model" && status.model_name) {
    const trained = status.trained_at ? `, trained ${formatIstDay(status.trained_at)}` : ""
    return `Forecast by the ${status.model_name} model${trained}, with the weather forecast and holidays.`
  }
  if (status.model_version) {
    // a trained "champion" that is the baseline: no ML model beat it by enough
    return "Based on historical averages for each half hour. The ML models did not beat them by enough yet."
  }
  return "Based on historical averages for each half hour (ML model not trained yet)."
}
