"use client"

/**
 * hotspot-list.tsx: ranked list of junctions in API order (worst first).
 * Each row links to the junction page.
 */

import Link from "next/link"
import { LevelBadge } from "@/components/traffic/level-badge"
import { UpdatedAgo } from "@/components/traffic/updated-ago"
import { formatDelay, formatNumber, formatSpeed } from "@/lib/format"
import type { LiveHotspot } from "@/lib/types"

function HotspotRow({ hotspot, rank }: { hotspot: LiveHotspot; rank: number }) {
  return (
    <li>
      <Link
        href={`/hotspots/${hotspot.id}`}
        className="block rounded-lg px-3 py-2.5 transition-colors hover:bg-secondary/60"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-medium">
            <span className="mr-2 font-mono text-muted-foreground">{rank}.</span>
            {hotspot.name}
          </span>
          <LevelBadge level={hotspot.level} />
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 text-sm">
          <span className="font-mono">
            {formatNumber(hotspot.current_speed_kmph)} / {formatSpeed(hotspot.free_flow_speed_kmph)}
          </span>
          <span className="font-mono">{formatDelay(hotspot.delay_min)}</span>
          {hotspot.road_closure && <span className="text-red-400">road closed</span>}
          <UpdatedAgo isoUtc={hotspot.slot_time} isStale={hotspot.is_stale} />
        </div>
      </Link>
    </li>
  )
}

export function HotspotList({ hotspots }: { hotspots: LiveHotspot[] }) {
  return (
    <section className="rounded-xl border border-border bg-card p-2">
      <h2 className="px-3 pb-1 pt-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        Junctions, worst first
      </h2>
      <ol className="divide-y divide-border/60">
        {hotspots.map((hotspot, index) => (
          <HotspotRow key={hotspot.id} hotspot={hotspot} rank={index + 1} />
        ))}
      </ol>
    </section>
  )
}
