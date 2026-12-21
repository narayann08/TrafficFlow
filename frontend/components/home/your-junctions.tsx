"use client"

/**
 * your-junctions.tsx: the junctions this visitor starred, as cards at the top of
 * the Live page: the reading now, its level, and how it compares with the usual
 * for this weekday and hour. Hidden until something is starred. Data: the live
 * list, plus each starred junction's typical week (GET /api/traffic/{id}/pattern).
 */

import Link from "next/link"
import { StarButton } from "@/components/traffic/star-button"
import { LevelTag } from "@/components/ui/lamp"
import { Skeleton } from "@/components/ui/skeleton"
import { usePattern } from "@/hooks/use-api"
import { useStarred } from "@/hooks/use-starred"
import { formatPercent } from "@/lib/format"
import type { LiveHotspot } from "@/lib/types"
import { compareWithUsual, usualCell } from "@/lib/usual"

function UsualLine({ hotspot }: { hotspot: LiveHotspot }) {
  const { data, error } = usePattern(hotspot.id)
  if (error && !data) return <p className="text-[13px] text-muted-foreground">Usual pattern unavailable</p>
  if (!data) return <Skeleton className="h-4 w-40" />
  const cell = usualCell(data.cells, new Date(hotspot.slot_time))
  if (!cell) return <p className="text-[13px] text-muted-foreground">No usual for this hour yet</p>
  const comparison = compareWithUsual(hotspot.congestion_ratio, cell.average_ratio)
  const color = comparison.tone === "slower" ? "var(--level-high)" : comparison.tone === "freer" ? "var(--level-low)" : undefined
  return (
    <p className="text-[13px] text-muted-foreground">
      <span className="font-semibold" style={{ color }}>
        {comparison.text}
      </span>{" "}
      (usually {formatPercent(cell.average_ratio)})
    </p>
  )
}

function JunctionCard({ hotspot }: { hotspot: LiveHotspot }) {
  return (
    <li className="panel group relative flex flex-col gap-4 p-5 transition-colors duration-150 hover:border-border-strong has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-accent has-[a:focus-visible]:ring-offset-2 has-[a:focus-visible]:ring-offset-background">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/hotspots/${hotspot.id}`} className="block truncate font-semibold outline-none after:absolute after:inset-0 after:content-['']">
            {hotspot.name}
          </Link>
          <p className="truncate text-[13px] text-muted-foreground">{hotspot.is_stale ? "Reading delayed" : hotspot.area}</p>
        </div>
        <StarButton id={hotspot.id} name={hotspot.name} className="relative z-10 -mt-1 -mr-2" />
      </div>
      <div className="flex items-end justify-between gap-3">
        <p className="figure text-[40px]">{formatPercent(hotspot.congestion_ratio)}</p>
        <LevelTag level={hotspot.level} className="pb-1" />
      </div>
      <UsualLine hotspot={hotspot} />
    </li>
  )
}

export function YourJunctions({ hotspots }: { hotspots: LiveHotspot[] }) {
  const { starredIds } = useStarred()
  const starred = starredIds.map((id) => hotspots.find((hotspot) => hotspot.id === id)).filter((hotspot): hotspot is LiveHotspot => !!hotspot)
  if (starred.length === 0) return null

  return (
    <section className="shell" aria-labelledby="yours-title">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h2 id="yours-title" className="display text-[28px] sm:text-[36px]">
          Your junctions
        </h2>
        <p className="text-[13px] text-muted-foreground">Starred on this device. Tap the star to remove one.</p>
      </div>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {starred.map((hotspot) => (
          <JunctionCard key={hotspot.id} hotspot={hotspot} />
        ))}
      </ul>
    </section>
  )
}
