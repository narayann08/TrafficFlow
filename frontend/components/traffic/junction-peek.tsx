"use client"

/**
 * junction-peek.tsx: the rich hover card for a junction in the live list.
 * It answers "is this normal?": the reading now, the usual for this weekday and
 * hour (from the typical-week pattern), the difference in points, and the last
 * 8 readings as small bars. Rendered in a portal so the scrolling list can't clip it.
 */

import { createPortal } from "react-dom"
import { LevelTag } from "@/components/ui/lamp"
import { Skeleton } from "@/components/ui/skeleton"
import { useHistory, usePattern } from "@/hooks/use-api"
import { formatIstTime, formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveHotspot } from "@/lib/types"
import { compareWithUsual, slotLabel, usualCell } from "@/lib/usual"
import { cn } from "@/lib/utils"

const WIDTH_PX = 296
const GAP_PX = 12
const RECENT_READINGS = 8

function RecentBars({ id }: { id: string }) {
  const { data, error } = useHistory(id, 24)
  if (error && !data) return <p className="text-[12px] text-muted-foreground">Recent readings unavailable</p>
  if (!data) return <Skeleton className="h-10 w-full" />
  const recent = data.points.slice(-RECENT_READINGS)
  if (recent.length === 0) return <p className="text-[12px] text-muted-foreground">No readings in the last 24 hours</p>
  return (
    <div>
      <div className="flex h-10 items-end gap-1" aria-hidden>
        {recent.map((point) => (
          <span
            key={point.slot_time}
            className="flex-1 rounded-[2px]"
            style={{ height: `${Math.max(8, point.congestion_ratio * 100)}%`, backgroundColor: LEVELS[point.level].fill }}
          />
        ))}
      </div>
      <div className="readout mt-1.5 flex justify-between text-[11px] text-muted-foreground">
        <span>{formatIstTime(recent[0].fetched_at)}</span>
        <span>{formatIstTime(recent[recent.length - 1].fetched_at)}</span>
      </div>
    </div>
  )
}

function UsualLine({ hotspot }: { hotspot: LiveHotspot }) {
  const { data, error } = usePattern(hotspot.id)
  if (error && !data) return <p className="text-[12px] text-muted-foreground">Usual pattern unavailable</p>
  if (!data) return <Skeleton className="h-4 w-2/3" />
  const cell = usualCell(data.cells, new Date(hotspot.slot_time))
  if (!cell) return <p className="text-[13px] text-muted-foreground">No usual yet for this hour</p>
  const comparison = compareWithUsual(hotspot.congestion_ratio, cell.average_ratio)
  return (
    <div className="space-y-1">
      <p
        className={cn(
          "text-[13px] font-medium",
          comparison.tone === "slower" ? "text-[var(--level-high)]" : comparison.tone === "freer" ? "text-[var(--level-low)]" : "text-foreground",
        )}
      >
        {comparison.text}
      </p>
      <p className="text-[12px] text-muted-foreground">
        Usually <span className="readout text-soft">{formatPercent(cell.average_ratio)}</span> on {slotLabel(cell)}
      </p>
    </div>
  )
}

export function JunctionPeek({ hotspot, anchor }: { hotspot: LiveHotspot; anchor: DOMRect }) {
  // only ever rendered after a hover, so document exists
  // to the left of the list; if there is no room, below the row
  const fitsLeft = anchor.left - WIDTH_PX - GAP_PX > 8
  const left = fitsLeft ? anchor.left - WIDTH_PX - GAP_PX : Math.max(8, anchor.right - WIDTH_PX)
  const top = fitsLeft ? Math.min(Math.max(72, anchor.top - 8), window.innerHeight - 260) : anchor.bottom + 8

  return createPortal(
    <div
      role="tooltip"
      className="animate-pop pointer-events-none fixed z-[1150] rounded-[12px] border border-border bg-card p-4 shadow-[var(--shadow-float)]"
      style={{ left, top, width: WIDTH_PX }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{hotspot.name}</p>
          <p className="truncate text-[12px] text-muted-foreground">{hotspot.area}</p>
        </div>
        <p className="readout text-xl leading-none font-semibold">{formatPercent(hotspot.congestion_ratio)}</p>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <LevelTag level={hotspot.level} />
        <span className="readout text-[12px] text-muted-foreground">{formatIstTime(hotspot.fetched_at)} reading</span>
      </div>
      <div className="my-3 h-px bg-border" />
      <UsualLine hotspot={hotspot} />
      <div className="mt-4">
        <p className="mb-2 text-[12px] text-muted-foreground">Last {RECENT_READINGS} readings</p>
        <RecentBars id={hotspot.id} />
      </div>
    </div>,
    document.body,
  )
}
