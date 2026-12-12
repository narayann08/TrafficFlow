/**
 * format.ts: how times, speeds and ratios are written on screen.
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

/** "2027-01-20T12:30:00Z" -> "18:00" (Indian time). */
export function formatIstTime(isoUtc: string): string {
  return IST_TIME.format(new Date(isoUtc))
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

/** 18 -> "18 km/h". */
export function formatSpeed(kmph: number): string {
  return `${formatNumber(kmph)} km/h`
}

/** 0.429 -> "43%". */
export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`
}

/** 2 -> "+2.0 min", -0.3 -> "-0.3 min" (extra time on this road segment). */
export function formatDelay(delayMin: number): string {
  const sign = delayMin >= 0 ? "+" : "-"
  return `${sign}${Math.abs(delayMin).toFixed(1)} min`
}
