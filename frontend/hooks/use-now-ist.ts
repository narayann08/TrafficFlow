/**
 * use-now-ist.ts: the time in India right now ("18:24"), or null while the page is
 * rendered on the server (the visitor's clock decides it, as in use-today-ist.ts).
 * Checked every 10 s, so the minute turns over at most 10 s late.
 */

import { useSyncExternalStore } from "react"
import { timeIst } from "@/lib/dates"

const CHECK_MS = 10_000

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, CHECK_MS)
  return () => clearInterval(timer)
}

export function useNowIst(): string | null {
  return useSyncExternalStore(subscribe, () => timeIst(), () => null)
}
