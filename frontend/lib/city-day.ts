/**
 * city-day.ts: reads GET /api/traffic/city/day for the words on the Live page:
 * how the newest city reading compares with a usual day of the same weekday.
 */

import type { CityDayResponse } from "@/lib/types"
import { compareWithUsual, type Comparison } from "@/lib/usual"

/** The newest slot today against the usual for the same half hour, or null when either is missing. */
export function cityVsUsual(day: CityDayResponse): (Comparison & { usual: number; time: string }) | null {
  const last = day.today[day.today.length - 1]
  if (!last) return null
  const usual = day.usual.find((slot) => slot.local_time === last.local_time)
  if (!usual) return null
  return { ...compareWithUsual(last.average_ratio, usual.average_ratio), usual: usual.average_ratio, time: last.local_time }
}

/** Below this many earlier days the usual is a rough guide: drawn fainter, worded carefully. */
export const FIRM_USUAL_DAYS = 2

/** "1 earlier Sunday" / "3 earlier Sundays": how much the usual line rests on. */
export function usualBasis(days: number, weekday: string): string {
  return `${days} earlier ${weekday}${days === 1 ? "" : "s"}`
}
