/**
 * dates.ts: Indian calendar dates as "YYYY-MM-DD" strings, the form the forecast API takes.
 *
 * Why it exists: forecasts are for IST days, whatever the visitor's own time zone.
 * Date strings are added up as UTC dates, so no daylight-saving shift can move them.
 */

const IST_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }) // en-CA = YYYY-MM-DD

const DAY_LABEL = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric" })
const LONG_DAY = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
})

/** Forecasts exist for today and the 6 days after it (the backend's limit). */
export const FORECAST_DAYS = 7

/** Today's date in India, e.g. "2027-01-20". */
export function todayIst(now: Date = new Date()): string {
  return IST_DATE.format(now)
}

const IST_TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })

/** The time in India right now, e.g. "18:24". */
export function timeIst(now: Date = new Date()): string {
  return IST_TIME.format(now)
}

/** The first half-hour slot at or after a time: "18:24" -> "18:30", "18:00" -> "18:00", "23:45" -> "24:00". */
export function nextSlotTime(time: string): string {
  const [hours, minutes] = time.split(":").map(Number)
  const total = Math.ceil((hours * 60 + minutes) / 30) * 30
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${total % 60 ? "30" : "00"}`
}

/** "2027-01-20" + 2 -> "2027-01-22". */
export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** "Today", "Tomorrow", then "Fri 22". */
export function dayChipLabel(isoDate: string, today: string): string {
  if (isoDate === today) return "Today"
  if (isoDate === addDays(today, 1)) return "Tomorrow"
  return DAY_LABEL.format(new Date(`${isoDate}T00:00:00Z`))
}

/** "2027-01-22" -> "Friday, 22 January". */
export function formatLongDate(isoDate: string): string {
  return LONG_DAY.format(new Date(`${isoDate}T00:00:00Z`))
}
