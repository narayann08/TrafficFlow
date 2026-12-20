/**
 * logo.tsx: the TrafficFlow mark: a small signal head (red, yellow, green
 * lamps, the same colours as the congestion levels) next to the wordmark.
 * The housing stays graphite in both themes, like a real signal head.
 */

import { cn } from "@/lib/utils"

// The dark theme's lamp colours: they always look lit, in either theme.
const LAMPS = [
  { cy: 8, color: "#ef4444" },
  { cy: 16, color: "#facc15" },
  { cy: 24, color: "#4ade80" },
]

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 32" className={cn("h-6 w-3", className)} aria-hidden>
      <rect x="0.5" y="0.5" width="15" height="31" rx="5" fill="#1c1c1f" stroke="rgb(255 255 255 / 0.12)" />
      {LAMPS.map((lamp) => (
        <circle key={lamp.cy} cx="8" cy={lamp.cy} r="3.4" fill={lamp.color} />
      ))}
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-[17px] font-semibold leading-none tracking-[-0.01em]">TrafficFlow</span>
    </span>
  )
}
