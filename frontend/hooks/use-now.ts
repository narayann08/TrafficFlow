/**
 * use-now.ts: the current time, refreshed every minute.
 *
 * Why it exists: the "Now" marks on the charts must keep moving even when SWR gets
 * the same data back (SWR does not re-render then).
 */

import { useEffect, useState } from "react"

const TICK_MS = 60_000

export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), TICK_MS)
    return () => clearInterval(timer)
  }, [])
  return now
}
