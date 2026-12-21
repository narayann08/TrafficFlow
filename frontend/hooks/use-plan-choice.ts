/**
 * use-plan-choice.ts: the trip planner's junctions and time window, remembered on
 * this device (localStorage) so a daily route is ready next time. The day is not
 * remembered: a saved date would soon be in the past.
 */

import { useCallback, useMemo, useSyncExternalStore } from "react"

const STORAGE_KEY = "trafficflow.plan"
export const MAX_ROUTE_JUNCTIONS = 3

export interface PlanChoice {
  ids: string[]
  from: string // "HH:MM", IST, on :00 or :30
  to: string // "HH:MM" or "24:00"
}

export const DEFAULT_PLAN: PlanChoice = { ids: [], from: "06:00", to: "22:00" }

const listeners = new Set<() => void>()
let unsaved: string | null = null // used when the browser blocks localStorage

function read(): string {
  if (unsaved !== null) return unsaved
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ""
  } catch {
    return ""
  }
}

const TIME = /^([01]\d|2[0-3]):(00|30)$|^24:00$/

function parse(text: string): PlanChoice {
  try {
    const value = JSON.parse(text) as Partial<PlanChoice>
    const ids = Array.isArray(value.ids) ? [...new Set(value.ids.filter((id): id is string => typeof id === "string"))] : []
    const from = typeof value.from === "string" && TIME.test(value.from) && value.from !== "24:00" ? value.from : DEFAULT_PLAN.from
    const to = typeof value.to === "string" && TIME.test(value.to) && value.to > from ? value.to : DEFAULT_PLAN.to
    return { ids: ids.slice(0, MAX_ROUTE_JUNCTIONS), from, to: to > from ? to : "24:00" }
  } catch {
    return DEFAULT_PLAN
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

export function usePlanChoice() {
  const text = useSyncExternalStore(subscribe, read, () => "")
  const choice = useMemo(() => parse(text), [text])
  const setChoice = useCallback((next: PlanChoice) => {
    const saved = JSON.stringify(next)
    try {
      localStorage.setItem(STORAGE_KEY, saved)
      unsaved = null
    } catch {
      unsaved = saved
    }
    listeners.forEach((listener) => listener())
  }, [])
  return { choice, setChoice }
}
