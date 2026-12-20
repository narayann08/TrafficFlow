/**
 * usual.ts: "how does now compare with usual?" A junction's usual ratio for the
 * current IST weekday and hour comes from its typical-week pattern
 * (GET /api/traffic/{id}/pattern); the difference is told in percentage points.
 */

import type { PatternCell } from "@/lib/types"

const IST_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  hour: "2-digit",
  hourCycle: "h23",
})
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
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

/** "Sun 17:00", the slot a usual value belongs to. */
export function slotLabel(cell: PatternCell): string {
  return `${WEEKDAYS[cell.day_of_week]} ${String(cell.hour).padStart(2, "0")}:00`
}

export type Comparison = { tone: "slower" | "usual" | "freer"; points: number; text: string }

/** Now against usual, in whole percentage points of free-flow speed. */
export function compareWithUsual(now: number, usual: number): Comparison {
  const points = Math.round((usual - now) * 100)
  if (Math.abs(points) < ABOUT_THE_SAME_PTS) return { tone: "usual", points, text: "About as usual for this hour" }
  return points > 0
    ? { tone: "slower", points, text: `${points} pts slower than usual` }
    : { tone: "freer", points: -points, text: `${-points} pts freer than usual` }
}
