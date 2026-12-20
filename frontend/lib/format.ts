/**
 * format.ts: how times, numbers and ratios are written on screen.
 *
 * Why it exists: the API sends UTC, but people in Ahmedabad read IST. Formatting
 * in one place keeps every page in Indian time (never the browser's own zone).
 */

const IST_TIME = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
})

const IST_DAY = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
})

/**
 * "18:30" -> "6:30 pm", "18:00" -> "6 pm", "00:00" -> "12 am", "24:00" -> "midnight".
 * Every time on screen goes through here, so the site reads times the way people say them.
 * The space before am/pm is a non-breaking one, so a line never ends with "8" and starts "pm".
 */
/** Keeps a number and its unit on one line: "8 pm", "12 min", "250 m". */
export const NBSP = "\u00a0"

export function clock(hhmm: string): string {
  if (hhmm === "24:00") return "midnight"
  const [hours, minutes] = hhmm.split(":").map(Number)
  const suffix = hours < 12 ? "am" : "pm"
  const hour12 = hours % 12 === 0 ? 12 : hours % 12
  return minutes === 0 ? `${hour12}${NBSP}${suffix}` : `${hour12}:${String(minutes).padStart(2, "0")}${NBSP}${suffix}`
}

/** 18 -> "6 pm" (an hour of the day). */
export function clockHour(hour: number): string {
  return clock(`${String(hour).padStart(2, "0")}:00`)
}

/** 18 -> "6–7 pm": a whole hour, as the typical-week averages cover (both its half hours). */
export function clockHourRange(hour: number): string {
  return clockRange(`${String(hour).padStart(2, "0")}:00`, `${String(hour + 1).padStart(2, "0")}:00`)
}

/** "07:00", "11:00" -> "7–11 am"; "11:00", "16:00" -> "11 am–4 pm"; "22:00", "24:00" -> "10 pm–midnight". */
export function clockRange(from: string, to: string): string {
  const start = clock(from)
  const end = clock(to)
  const [startTime, startSuffix] = start.split(NBSP)
  return end.endsWith(`${NBSP}${startSuffix}`) ? `${startTime}–${end}` : `${start}–${end}`
}

/** "2027-01-20T12:30:00Z" -> "6 pm" (Indian time). */
export function formatIstTime(isoUtc: string): string {
  return clock(IST_TIME.format(new Date(isoUtc)).replace(/^24:/, "00:"))
}

/** "2027-01-20T12:30:00Z" -> "Wed, 20 Jan" (Indian date). */
export function formatIstDay(isoUtc: string): string {
  return IST_DAY.format(new Date(isoUtc))
}

/** Whole minutes between an ISO time and now. */
export function minutesAgo(isoUtc: string, now: Date = new Date()): number {
  return Math.max(0, Math.round((now.getTime() - new Date(isoUtc).getTime()) / 60_000))
}

/** 7 -> "7 min ago", 135 -> "2 h 15 min ago". */
export function formatAgo(minutes: number): string {
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} h ago` : `${hours} h ${rest} min ago`
}

/** 18 -> "18", 18.25 -> "18.3": whole numbers stay whole so they match the API exactly. */
export function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

/**
 * How long a drive that takes `emptyMinutes` on empty roads takes at this ratio.
 * The ratio is empty-road time divided by time now, so 50% -> twice as long.
 * Floored at 5% so a near-zero reading doesn't print an absurd number.
 */
export function tripMinutes(ratio: number, emptyMinutes = 10): number {
  return Math.round(emptyMinutes / Math.max(ratio, 0.05))
}

/** 0.429 -> "42%". Rounds down, so 0.598 never shows as "60%" next to the level below 60%. */
export function formatPercent(ratio: number): string {
  return `${Math.floor(ratio * 100 + 1e-6)}%` // 1e-6: 0.57 * 100 is 56.99999...
}
