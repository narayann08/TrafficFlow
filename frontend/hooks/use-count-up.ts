/**
 * use-count-up.ts: animates a number from its previous value to a new one
 * (about 0.25 s, easing out). Jumps straight to the value if the visitor
 * prefers reduced motion.
 *
 * Why it exists: readouts that roll to their value make fresh data noticeable.
 */

import { useEffect, useRef, useState } from "react"

const DURATION_MS = 240

const easeOutCubic = (progress: number) => 1 - (1 - progress) ** 3

export function useCountUp(target: number): number {
  const [shown, setShown] = useState(0)
  const startRef = useRef(0)

  useEffect(() => {
    const from = startRef.current
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const startedAt = performance.now()
    let frame = 0

    const step = (now: number) => {
      const progress = reduceMotion ? 1 : Math.min(1, (now - startedAt) / DURATION_MS)
      const value = from + (target - from) * easeOutCubic(progress)
      setShown(value)
      startRef.current = value
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target])

  return shown
}
