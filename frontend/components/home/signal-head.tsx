"use client"

/**
 * signal-head.tsx: a small traffic signal set inline in the home headline
 * ("Ahmedabad is [signal] busy but moving."). The lit lamp is the city's level
 * right now: green at the bottom for free flow, amber in the middle for moderate,
 * the top lamp for slow (orange) and jammed (red). On arrival it runs through
 * its lamps once, like a signal switching on, then settles; reduced motion skips that.
 */

import { useEffect, useState } from "react"
import { LEVELS } from "@/lib/levels"
import type { Level } from "@/lib/types"
import { cn } from "@/lib/utils"

type Lamp = 0 | 1 | 2 // top, middle, bottom

const LAMP_OF: Record<Level, Lamp> = { heavy: 0, high: 0, normal: 1, low: 2 }
const CYCLE_COLOURS = ["var(--lamp-heavy)", "var(--lamp-normal)", "var(--lamp-low)"]
const STEP_MS = 170

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function SignalHead({ level, className }: { level: Level | null; className?: string }) {
  // -1 = settled on the live level; 0..2 = the lamp lit during the switch-on run
  const [step, setStep] = useState<number>(() => (prefersReducedMotion() ? -1 : 0))

  useEffect(() => {
    if (step < 0) return
    const timer = setTimeout(() => setStep(step >= 2 ? -1 : step + 1), STEP_MS)
    return () => clearTimeout(timer)
  }, [step])

  const lit: Lamp | null = step >= 0 ? (step as Lamp) : level ? LAMP_OF[level] : null
  const colour = (lamp: Lamp) => (step >= 0 ? CYCLE_COLOURS[lamp] : level ? LEVELS[level].fill : "transparent")

  return (
    <svg
      viewBox="0 0 30 64"
      className={cn("inline-block h-[0.8em] w-auto shrink-0 align-[-0.04em]", className)}
      role="img"
      aria-label={level ? `Signal showing ${LEVELS[level].label}` : "Signal with no fresh reading"}
    >
      {/* the housing stays graphite in both themes, like the logo's; the faint edge keeps it visible on the dark page */}
      <rect x="1" y="1" width="28" height="62" rx="9" fill="#1c1c1f" stroke="rgb(255 255 255 / 0.14)" strokeWidth="1.5" />
      {[0, 1, 2].map((lamp) => {
        const on = lit === lamp
        return (
          <circle
            key={lamp}
            cx="15"
            cy={13 + lamp * 19}
            r="7"
            fill={on ? colour(lamp as Lamp) : "#3a3a40"}
            style={{ transition: "fill 120ms linear" }}
          />
        )
      })}
    </svg>
  )
}
