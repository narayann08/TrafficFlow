/**
 * level-mix.tsx: one segmented bar showing how many junctions are at each level
 * right now, with the counts written underneath.
 */

import { Lamp } from "@/components/ui/lamp"
import { LEVEL_ORDER, LEVELS } from "@/lib/levels"
import type { LiveHotspot } from "@/lib/types"

export function LevelMix({ hotspots }: { hotspots: LiveHotspot[] }) {
  const counts = LEVEL_ORDER.map((level) => ({
    level,
    count: hotspots.filter((hotspot) => hotspot.level === level).length,
  }))

  return (
    <div className="space-y-3">
      <div className="flex h-2 gap-[3px]" aria-hidden>
        {counts
          .filter(({ count }) => count > 0)
          .map(({ level, count }) => (
            <span key={level} className="animate-bar-grow h-full rounded-[2px]" style={{ flexGrow: count, backgroundColor: LEVELS[level].fill }} />
          ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
        {counts.map(({ level, count }) => (
          <li key={level} className="flex items-center gap-2">
            <Lamp level={level} dim={count === 0} />
            <span className="text-soft">{LEVELS[level].label}</span>
            <span className="readout ml-auto text-foreground">{count}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
