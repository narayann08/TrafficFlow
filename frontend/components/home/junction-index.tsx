/**
 * junction-index.tsx: the end of the Live page: every junction A to Z, grouped
 * by first letter, with its lamp and reading, so a visitor can find their own
 * without searching. Data: GET /api/traffic/live.
 */

import Link from "next/link"
import { Lamp } from "@/components/ui/lamp"
import { formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveHotspot } from "@/lib/types"

function byInitial(hotspots: LiveHotspot[]): [string, LiveHotspot[]][] {
  const groups = new Map<string, LiveHotspot[]>()
  for (const hotspot of [...hotspots].sort((a, b) => a.name.localeCompare(b.name))) {
    const initial = hotspot.name[0].toUpperCase()
    groups.set(initial, [...(groups.get(initial) ?? []), hotspot])
  }
  return [...groups]
}

export function JunctionIndex({ hotspots }: { hotspots: LiveHotspot[] }) {
  return (
    <section className="shell py-16 lg:py-24" aria-labelledby="index-title">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <h2 id="index-title" className="display text-[28px] sm:text-[36px]">
          All junctions, A to Z
        </h2>
        <p className="text-[13px] text-muted-foreground">Check yours before you leave</p>
      </div>
      <div className="mt-6 gap-x-10 sm:columns-2 lg:columns-3 xl:columns-4">
        {byInitial(hotspots).map(([initial, members]) => (
          <div key={initial} className="mb-4 grid break-inside-avoid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2">
            <span className="readout pt-2 text-[12px] text-muted-foreground" aria-hidden>
              {initial}
            </span>
            <ul>
              {members.map((hotspot) => (
                <li key={hotspot.id}>
                  <Link
                    href={`/hotspots/${hotspot.id}`}
                    className="group -mx-2 flex h-9 items-center gap-2.5 rounded-[6px] px-2 transition-colors duration-150 hover:bg-muted"
                  >
                    <Lamp level={hotspot.level} dim={hotspot.is_stale} />
                    <span className="min-w-0 flex-1 truncate text-sm">{hotspot.name}</span>
                    <span className="shrink-0 text-[12px]" style={{ color: LEVELS[hotspot.level].color }}>
                      {LEVELS[hotspot.level].label}
                    </span>
                    <span className="readout w-8 shrink-0 text-right text-[12px] text-muted-foreground group-hover:text-foreground">
                      {formatPercent(hotspot.congestion_ratio)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
