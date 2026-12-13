/**
 * logo.tsx: the TrafficFlow mark: a small traffic light (red, yellow, green
 * lamps, the same colours as the congestion levels) next to the wordmark.
 * The housing stays dark in both themes, like a real signal head.
 */

import { cn } from "@/lib/utils"

// The dark theme's level colours: the lamps always look lit, in either theme.
const LAMPS = [
  { cy: 7.5, color: "#fb7185" },
  { cy: 16, color: "#facc15" },
  { cy: 24.5, color: "#4ade80" },
]

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 32" className={cn("h-7 w-[18px]", className)} aria-hidden>
      <rect x="1" y="1" width="18" height="30" rx="6" fill="#1c1b19" className="stroke-border-strong" strokeWidth="1" />
      {LAMPS.map((lamp) => (
        <circle key={lamp.cy} cx="10" cy={lamp.cy} r="3.6" style={{ fill: lamp.color }} />
      ))}
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <LogoMark />
      <span className="font-display text-[21px] font-bold leading-none tracking-[-0.02em]">TrafficFlow</span>
    </span>
  )
}
