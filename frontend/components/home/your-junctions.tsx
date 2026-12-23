"use client"

/**
 * your-junctions.tsx: the junctions this visitor starred, first thing on the home
 * page: the reading now, its level, and how it compares with the usual for this
 * weekday and hour. Kept low, so the city's scene still shows under it. Hidden until
 * something is starred. Data: the live list, plus each starred junction's typical
 * week (GET /api/traffic/{id}/pattern).
 */

import Link from "next/link"
import { useState } from "react"
import { StarButton } from "@/components/traffic/star-button"
import { LevelTag } from "@/components/ui/lamp"
import { Skeleton } from "@/components/ui/skeleton"
import { usePattern } from "@/hooks/use-api"
import { useStarred } from "@/hooks/use-starred"
import { formatPercent } from "@/lib/format"
import type { LiveHotspot } from "@/lib/types"
import { compareWithUsual, usualCell } from "@/lib/usual"

/** Two rows on a desktop. The rest is one tap away, so a long list doesn't bury the page. */
const SHOWN_AT_FIRST = 6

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
    <li className="panel group relative flex items-center gap-3 py-3.5 pr-2 pl-4 transition-colors duration-150 hover:border-border-strong has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-accent has-[a:focus-visible]:ring-offset-2 has-[a:focus-visible]:ring-offset-background">
      <div className="min-w-0 flex-1 space-y-0.5">
        <Link href={`/hotspots/${hotspot.id}`} className="block truncate font-semibold outline-none after:absolute after:inset-0 after:content-['']">
          {hotspot.name}
        </Link>
        {hotspot.is_stale ? <p className="text-[13px] text-muted-foreground">Reading delayed</p> : <UsualLine hotspot={hotspot} />}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <p className="figure text-[26px]">{formatPercent(hotspot.congestion_ratio)}</p>
        <LevelTag level={hotspot.level} />
      </div>
      <StarButton id={hotspot.id} name={hotspot.name} className="relative z-10" />
    </li>
  )
}

export function YourJunctions({ hotspots }: { hotspots: LiveHotspot[] }) {
  const { starredIds } = useStarred()
  const [showAll, setShowAll] = useState(false)
  const starred = starredIds.map((id) => hotspots.find((hotspot) => hotspot.id === id)).filter((hotspot): hotspot is LiveHotspot => !!hotspot)
  if (starred.length === 0) return null
  const shown = showAll ? starred : starred.slice(0, SHOWN_AT_FIRST)

  return (
    <section className="shell pt-6 sm:pt-8" aria-labelledby="yours-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
        <h2 id="yours-title" className="display text-[22px] sm:text-[26px]">
          Your junctions right now
        </h2>
        {starred.length > SHOWN_AT_FIRST && (
          <button
            type="button"
            className="-my-2 py-2 text-[13px] font-semibold text-accent underline-offset-4 hover:underline"
            aria-expanded={showAll}
            onClick={() => setShowAll(!showAll)}
          >
            {showAll ? "Show fewer" : `Show all ${starred.length}`}
          </button>
        )}
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((hotspot) => (
          <JunctionCard key={hotspot.id} hotspot={hotspot} />
        ))}
      </ul>
    </section>
  )
}
