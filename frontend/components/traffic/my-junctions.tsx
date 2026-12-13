"use client"

/**
 * my-junctions.tsx: the visitor's starred junctions at the top of the Live page,
 * slowest first like every other list. Shows nothing until one is starred.
 */

import Link from "next/link"
import { LevelBadge } from "@/components/traffic/level-badge"
import { SpeedBar } from "@/components/traffic/speed-bar"
import { StarButton } from "@/components/traffic/star-button"
import { UpdatedAgo } from "@/components/traffic/updated-ago"
import { useStarred } from "@/hooks/use-starred"
import { formatDelay, formatNumber } from "@/lib/format"
import type { LiveHotspot } from "@/lib/types"

function MyJunction({ hotspot }: { hotspot: LiveHotspot }) {
  return (
    <li className="panel flex items-start overflow-hidden">
      <Link
        href={`/hotspots/${hotspot.id}`}
        className="group min-w-0 flex-1 space-y-2.5 py-4 pl-4"
      >
        <span className="block truncate text-[15px] font-medium group-hover:text-accent">{hotspot.name}</span>
        <SpeedBar ratio={hotspot.congestion_ratio} level={hotspot.level} />
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <LevelBadge level={hotspot.level} />
          <span className="readout">
            {formatNumber(hotspot.current_speed_kmph)}/{formatNumber(hotspot.free_flow_speed_kmph)} km/h
          </span>
          <span className="readout">{formatDelay(hotspot.delay_min)} delay</span>
          {hotspot.road_closure && <span className="font-semibold text-destructive">Closed</span>}
          {hotspot.is_stale && <UpdatedAgo isoUtc={hotspot.slot_time} isStale />}
        </span>
      </Link>
      <StarButton id={hotspot.id} name={hotspot.name} className="m-1" />
    </li>
  )
}

export function MyJunctions({ hotspots }: { hotspots: LiveHotspot[] }) {
  const { starredIds } = useStarred()
  const mine = hotspots.filter((hotspot) => starredIds.includes(hotspot.id))
  if (mine.length === 0) return null
  return (
    <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6" aria-labelledby="my-junctions">
      <h2 id="my-junctions" className="font-semibold">My junctions</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {mine.map((hotspot) => (
          <MyJunction key={hotspot.id} hotspot={hotspot} />
        ))}
      </ul>
    </section>
  )
}
