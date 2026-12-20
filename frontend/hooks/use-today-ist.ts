/**
 * use-today-ist.ts: today's date in India ("YYYY-MM-DD"), or null while the page
 * is rendered on the server.
 *
 * Why it exists: the date depends on the visitor's clock, so the server must not
 * guess it (that would cause hydration mismatches). It also rolls over at midnight
 * IST on a page left open.
 */

import { useSyncExternalStore } from "react"
import { todayIst } from "@/lib/dates"

const CHECK_MS = 60_000

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, CHECK_MS)
  return () => clearInterval(timer)
}

export function useTodayIst(): string | null {
  return useSyncExternalStore(subscribe, () => todayIst(), () => null)
}
