"use client"

/**
 * hotspot-list.tsx: junctions ranked slowest first, with starred ones on top. Hovering
 * or focusing a row lights up its marker on the map; clicking opens the junction.
 */

import Link from "next/link"
import { LevelBadge } from "@/components/traffic/level-badge"
import { SpeedBar } from "@/components/traffic/speed-bar"
import { StarButton } from "@/components/traffic/star-button"
import { UpdatedAgo } from "@/components/traffic/updated-ago"
import { useStarred } from "@/hooks/use-starred"
import { formatDelay, formatNumber } from "@/lib/format"
import type { LiveHotspot } from "@/lib/types"
import { cn } from "@/lib/utils"

interface RowProps {
  hotspot: LiveHotspot
  rank: number
  isFocused: boolean
  onFocusChange: (id: string | null) => void
}

function HotspotRow({ hotspot, rank, isFocused, onFocusChange }: RowProps) {
  return (
    <li
      className={cn(
        "flex items-center border-b border-border pr-1 transition-colors last:border-none",
        isFocused ? "bg-muted" : "hover:bg-muted/60",
      )}
    >
      <Link
        href={`/hotspots/${hotspot.id}`}
        onMouseEnter={() => onFocusChange(hotspot.id)}
        onMouseLeave={() => onFocusChange(null)}
        onFocus={() => onFocusChange(hotspot.id)}
        onBlur={() => onFocusChange(null)}
        className="grid min-w-0 flex-1 grid-cols-[1.5rem_1fr_auto] items-center gap-x-3 py-3.5 pl-4 pr-1"
      >
        <span className="readout text-xs text-muted-foreground">{rank}</span>
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="min-w-0 text-[15px] leading-snug font-medium">{hotspot.name}</span>
            {hotspot.road_closure && <span className="text-xs font-semibold text-destructive">Closed</span>}
          </div>
          <SpeedBar ratio={hotspot.congestion_ratio} level={hotspot.level} />
          <div className="flex flex-wrap gap-x-3 text-xs">
            <span className="readout text-muted-foreground">{formatDelay(hotspot.delay_min)} delay</span>
            {hotspot.is_stale && <UpdatedAgo isoUtc={hotspot.slot_time} isStale />}
          </div>
        </div>
        <div className="space-y-1.5 text-right">
          <p className="readout text-lg leading-none">
            {formatNumber(hotspot.current_speed_kmph)}
            <span className="text-xs text-muted-foreground">/{formatNumber(hotspot.free_flow_speed_kmph)}</span>
          </p>
          <LevelBadge level={hotspot.level} />
        </div>
      </Link>
      <StarButton id={hotspot.id} name={hotspot.name} />
    </li>
  )
}

export function HotspotList({
  hotspots,
  matches,
  focusedId,
  onFocusChange,
}: {
  hotspots: LiveHotspot[]
  matches: LiveHotspot[] // the rows in display order; ranks still count every junction
  focusedId: string | null
  onFocusChange: (id: string | null) => void
}) {
  const { starredIds } = useStarred()
  const hasStarred = matches.some((hotspot) => starredIds.includes(hotspot.id))
  const order = hasStarred ? "Starred, then slowest" : "Slowest first"
  return (
    <section className="flex min-h-0 flex-col" aria-label={`Junctions: ${order}`}>
      <div className="flex items-baseline justify-between border-b border-border px-4 py-3">
        <h3 className="font-semibold">{order}</h3>
        <span className="text-xs text-muted-foreground">km/h now / free flow</span>
      </div>
      <ol className="min-h-0 flex-1 overflow-y-auto">
        {matches.length === 0 && (
          <li className="px-4 py-6 text-sm leading-relaxed text-muted-foreground">
            No junction matches that. We follow {hotspots.length} junctions so far. Try a shorter name, or an area.
          </li>
        )}
        {matches.map((hotspot) => (
          <HotspotRow
            key={hotspot.id}
            hotspot={hotspot}
            rank={hotspots.indexOf(hotspot) + 1}
            isFocused={focusedId === hotspot.id}
            onFocusChange={onFocusChange}
          />
        ))}
      </ol>
    </section>
  )
}
