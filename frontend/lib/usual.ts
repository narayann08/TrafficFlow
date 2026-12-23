/**
 * usual.ts: "how does now compare with usual?" A junction's usual ratio for the
 * current IST weekday and hour comes from its typical-week pattern
 * (GET /api/traffic/{id}/pattern), which holds earlier days only (not today, not
 * holidays); the difference is told in percentage points.
 */

import { clockHourRange, wholePercent } from "@/lib/format"
import type { PatternCell } from "@/lib/types"

const IST_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  hour: "2-digit",
  hourCycle: "h23",
})
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
const ABOUT_THE_SAME_PTS = 4 // within this many points counts as "about usual"

/** IST weekday (0 = Monday, as the API counts) and hour for a moment. */
export function istSlot(at: Date): { day: number; hour: number } {
  const parts = IST_PARTS.formatToParts(at)
  const weekday = parts.find((part) => part.type === "weekday")?.value ?? "Mon"
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0)
  return { day: Math.max(0, WEEKDAYS.indexOf(weekday)), hour }
}

export function usualCell(cells: PatternCell[], at: Date): PatternCell | undefined {
  const { day, hour } = istSlot(at)
  return cells.find((cell) => cell.day_of_week === day && cell.hour === hour)
}

/**
 * "Sundays 5–6 pm", the slot a usual value belongs to. Said as an hour range because
 * the typical week averages whole hours: a 5:30 reading is compared with 5–6 pm.
 */
export function slotLabel(cell: PatternCell): string {
  return `${WEEKDAY_NAMES[cell.day_of_week]}s ${clockHourRange(cell.hour)}`
}

/** 0 -> "Monday" (the API counts Monday as 0). */
export function weekdayName(day: number): string {
  return WEEKDAY_NAMES[day] ?? ""
}

export type Comparison = { tone: "slower" | "usual" | "freer"; points: number; text: string }

/** Now against usual, in whole points: the difference between the two percentages as they are shown. */
export function compareWithUsual(now: number, usual: number): Comparison {
  const points = wholePercent(usual) - wholePercent(now)
  if (Math.abs(points) < ABOUT_THE_SAME_PTS) return { tone: "usual", points, text: "About the same as usual" }
  return points > 0
    ? { tone: "slower", points, text: `${points} points slower than usual` }
    : { tone: "freer", points: -points, text: `${-points} points freer than usual` }
}
