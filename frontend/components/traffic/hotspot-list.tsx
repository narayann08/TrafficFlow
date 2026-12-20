"use client"

/**
 * hotspot-list.tsx: junctions ranked slowest first, with starred ones on top.
 * Hovering or focusing a row lights up its marker on the map; resting the
 * pointer on a row opens a hover card comparing now with usual; clicking opens the junction.
 */

import { Star } from "lucide-react"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { JunctionPeek } from "@/components/traffic/junction-peek"
import { StarButton } from "@/components/traffic/star-button"
import { LevelTag } from "@/components/ui/lamp"
import { useStarred } from "@/hooks/use-starred"
import { formatPercent } from "@/lib/format"
import type { LiveHotspot } from "@/lib/types"
import { cn } from "@/lib/utils"

const PEEK_DELAY_MS = 350

interface RowProps {
  hotspot: LiveHotspot
  rank: number
  isFocused: boolean
  isStarred: boolean
  onEnter: (hotspot: LiveHotspot, row: HTMLElement, byPointer: boolean) => void
  onLeave: () => void
}

function HotspotRow({ hotspot, rank, isFocused, isStarred, onEnter, onLeave }: RowProps) {
  const rowRef = useRef<HTMLLIElement>(null)
  return (
    <li
      ref={rowRef}
      className={cn("group flex items-center pr-2 transition-colors duration-150", isFocused ? "bg-muted" : "hover:bg-muted/70")}
    >
      <Link
        href={`/hotspots/${hotspot.id}`}
        onMouseEnter={() => rowRef.current && onEnter(hotspot, rowRef.current, true)}
        onMouseLeave={onLeave}
        onFocus={() => rowRef.current && onEnter(hotspot, rowRef.current, false)}
        onBlur={onLeave}
        className="grid min-w-0 flex-1 grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-2 py-2.5 pl-4 outline-offset-[-2px]"
      >
        <span className="readout text-[12px] text-muted-foreground">
          {isStarred ? <Star className="size-3.5 fill-current text-accent" strokeWidth={1.75} aria-label="Starred" /> : String(rank).padStart(2, "0")}
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{hotspot.name}</span>
            {hotspot.road_closure && <span className="shrink-0 text-[12px] font-medium text-destructive">Part closed</span>}
          </span>
          <span className="block truncate text-[12px] text-muted-foreground">
            {hotspot.is_stale ? <span className="text-warning">Reading delayed</span> : hotspot.area}
          </span>
        </span>
        <span className="flex flex-col items-end gap-0.5 pl-2">
          <span className="readout text-sm">{formatPercent(hotspot.congestion_ratio)}</span>
          <LevelTag level={hotspot.level} className="text-[12px]" />
        </span>
      </Link>
      <StarButton id={hotspot.id} name={hotspot.name} className="ml-1 opacity-60 group-hover:opacity-100 focus-visible:opacity-100 aria-pressed:opacity-100" />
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
  const [peek, setPeek] = useState<{ hotspot: LiveHotspot; anchor: DOMRect } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  // a scrolling list moves the rows away from the card: close it
  useEffect(() => {
    const close = () => setPeek(null)
    const list = listRef.current
    list?.addEventListener("scroll", close, { passive: true })
    window.addEventListener("scroll", close, { passive: true })
    return () => {
      list?.removeEventListener("scroll", close)
      window.removeEventListener("scroll", close)
    }
  }, [])

  function enter(hotspot: LiveHotspot, row: HTMLElement, byPointer: boolean) {
    onFocusChange(hotspot.id)
    clearTimeout(timer.current)
    if (!byPointer || !window.matchMedia("(hover: hover) and (min-width: 1024px)").matches) return
    timer.current = setTimeout(() => setPeek({ hotspot, anchor: row.getBoundingClientRect() }), PEEK_DELAY_MS)
  }

  function leave() {
    onFocusChange(null)
    clearTimeout(timer.current)
    setPeek(null)
  }

  const hasStarred = matches.some((hotspot) => starredIds.includes(hotspot.id))
  return (
    <section className="flex min-h-0 flex-col" aria-label={hasStarred ? "Junctions: starred, then slowest" : "Junctions: slowest first"}>
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-4 text-[12px] text-muted-foreground">
        <span>{hasStarred ? "Starred, then slowest" : "Slowest first"}</span>
        <span>% of free-flow speed</span>
      </div>
      <ol ref={listRef} className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
        {matches.length === 0 && (
          <li className="px-4 py-8 text-sm leading-6 text-soft">
            No junction matches that. TrafficFlow follows {hotspots.length} junctions; try a shorter name or an area.
          </li>
        )}
        {matches.map((hotspot) => (
          <HotspotRow
            key={hotspot.id}
            hotspot={hotspot}
            rank={hotspots.indexOf(hotspot) + 1}
            isFocused={focusedId === hotspot.id}
            isStarred={starredIds.includes(hotspot.id)}
            onEnter={enter}
            onLeave={leave}
          />
        ))}
      </ol>
      {peek && <JunctionPeek hotspot={peek.hotspot} anchor={peek.anchor} />}
    </section>
  )
}
