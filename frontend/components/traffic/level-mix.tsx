/**
 * level-mix.tsx: one segmented bar showing how many junctions are at each level
 * right now (e.g. 8 low, 2 normal), with the counts written underneath.
 */

import { LEVEL_ORDER, LEVELS } from "@/lib/levels"
import type { LiveHotspot } from "@/lib/types"

export function LevelMix({ hotspots }: { hotspots: LiveHotspot[] }) {
  const counts = LEVEL_ORDER.map((level) => ({
    level,
    count: hotspots.filter((hotspot) => hotspot.level === level).length,
  })).filter(({ count }) => count > 0)

  return (
    <div className="space-y-2.5">
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
        {counts.map(({ level, count }) => (
          <span key={level} className="animate-bar-grow h-full" style={{ flexGrow: count, backgroundColor: LEVELS[level].color }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {counts.map(({ level, count }) => (
          <li key={level} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: LEVELS[level].color }} aria-hidden />
            <span className="readout font-medium text-foreground">{count}</span> {LEVELS[level].label.toLowerCase()}
          </li>
        ))}
      </ul>
    </div>
  )
}
