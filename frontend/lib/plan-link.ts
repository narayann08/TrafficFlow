/**
 * plan-link.ts: a trip plan as a link (/plan?junctions=a,b&date=2027-01-21&from=07:00&to=11:00),
 * so a plan can be sent to someone. Reading a link checks every part: a bad
 * link opens the planner as it was, never half-filled with nonsense.
 */

import { MAX_ROUTE_JUNCTIONS } from "@/hooks/use-plan-choice"

export interface SharedPlan {
  ids: string[]
  date: string | null // YYYY-MM-DD, or null when the link has none
  from: string
  to: string
}

const TIME = /^([01]\d|2[0-3]):(00|30)$/
const END_TIME = /^([01]\d|2[0-3]):(00|30)$|^24:00$/
const ID = /^[a-z0-9-]+$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

export function planLink(origin: string, plan: SharedPlan): string {
  const params = new URLSearchParams({ junctions: plan.ids.join(","), from: plan.from, to: plan.to })
  if (plan.date) params.set("date", plan.date)
  return `${origin}/plan?${params.toString()}`
}

/** The plan in a link's query string, or null if there is none or any part is invalid. */
export function readPlanLink(search: string): SharedPlan | null {
  const params = new URLSearchParams(search)
  // a junction named twice counts once, as the API counts it (else the answer never matches the route)
  const ids = [...new Set((params.get("junctions") ?? "").split(",").filter(Boolean))]
  const from = params.get("from") ?? ""
  const to = params.get("to") ?? ""
  const date = params.get("date")
  const isValid =
    ids.length > 0 &&
    ids.length <= MAX_ROUTE_JUNCTIONS &&
    ids.every((id) => ID.test(id)) &&
    TIME.test(from) &&
    END_TIME.test(to) &&
    to > from &&
    (date === null || (DATE.test(date) && !Number.isNaN(Date.parse(date))))
  return isValid ? { ids, date, from, to } : null
}

/** Whole days from `today` to `date` (both YYYY-MM-DD). */
export function daysBetween(today: string, date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
}
