"use client"

/**
 * hotspot-list.tsx: junctions ranked slowest first (the API's order), each with
 * a speed bar. Each row links to the junction page.
 */

import Link from "next/link"
import { LevelBadge } from "@/components/traffic/level-badge"
import { SpeedBar } from "@/components/traffic/speed-bar"
import { UpdatedAgo } from "@/components/traffic/updated-ago"
import { formatDelay, formatNumber, formatSpeed } from "@/lib/format"
import type { LiveHotspot } from "@/lib/types"

function HotspotRow({ hotspot, rank }: { hotspot: LiveHotspot; rank: number }) {
  return (
    <li>
      <Link
        href={`/hotspots/${hotspot.id}`}
        className="group grid grid-cols-[1.5rem_1fr] gap-x-2 px-4 py-3.5 transition-colors hover:bg-secondary/60 focus-visible:bg-secondary/60"
      >
        <span className="pt-0.5 text-sm font-semibold text-muted-foreground">{rank}</span>
        <div className="min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <span className="font-bold leading-snug group-hover:underline group-hover:underline-offset-4">
              {hotspot.name}
            </span>
            <LevelBadge level={hotspot.level} className="shrink-0" />
          </div>
          <SpeedBar ratio={hotspot.congestion_ratio} level={hotspot.level} />
          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[13px]">
            <span>
              <strong>{formatNumber(hotspot.current_speed_kmph)}</strong>
              <span className="text-muted-foreground"> of {formatSpeed(hotspot.free_flow_speed_kmph)}</span>
            </span>
            <span className="text-muted-foreground">{formatDelay(hotspot.delay_min)} delay</span>
            {hotspot.road_closure && <span className="font-semibold text-destructive">Road closed</span>}
            <UpdatedAgo isoUtc={hotspot.slot_time} isStale={hotspot.is_stale} />
          </div>
        </div>
      </Link>
    </li>
  )
}

export function HotspotList({ hotspots }: { hotspots: LiveHotspot[] }) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <h2 className="border-b border-border px-4 py-3 text-base font-bold">Slowest first</h2>
      <ol className="divide-y divide-border">
        {hotspots.map((hotspot, index) => (
          <HotspotRow key={hotspot.id} hotspot={hotspot} rank={index + 1} />
        ))}
      </ol>
    </section>
  )
}
