/**
 * speed-bar.tsx: a thin bar filled to current speed ÷ free-flow speed, in the
 * level colour, so junctions can be compared at a glance.
 */

import { formatPercent } from "@/lib/format"
import { LEVELS, type Level } from "@/lib/levels"
import { cn } from "@/lib/utils"

export function SpeedBar({
  ratio,
  level,
  onDark = false,
  className,
}: {
  ratio: number
  level: Level
  onDark?: boolean
  className?: string
}) {
  return (
    <div
      className={cn("h-1.5 w-full overflow-hidden rounded-full", onDark ? "bg-white/15" : "bg-muted", className)}
      role="img"
      aria-label={`${formatPercent(ratio)} of free-flow speed`}
    >
      <div
        className="animate-bar-grow h-full rounded-full"
        style={{ width: `${Math.min(1, Math.max(0, ratio)) * 100}%`, backgroundColor: LEVELS[level].color }}
      />
    </div>
  )
}
