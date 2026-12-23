"use client"

/**
 * hotspot-list.tsx: junctions ranked slowest first, or A to Z, with starred ones on
 * top. On phones only the first 5 show until "Show all", so the list never becomes a
 * scroll area inside the scrolling page; on desktop it scrolls beside the map.
 * Hovering or focusing a row lights up its marker on the map; resting the
 * pointer on a row opens a hover card comparing now with usual; clicking opens the junction.
 */

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { JunctionPeek } from "@/components/traffic/junction-peek"
import { StarButton } from "@/components/traffic/star-button"
import { Segmented } from "@/components/ui/segmented"
import { LevelTag } from "@/components/ui/lamp"
import { useStarred } from "@/hooks/use-starred"
import { formatPercent } from "@/lib/format"
import type { LiveHotspot } from "@/lib/types"
import { cn } from "@/lib/utils"

const PEEK_DELAY_MS = 350
const PHONE_ROWS = 5 // rows shown on phones before "Show all"

export type ListOrder = "slowest" | "az"

const ORDERS: { value: ListOrder; label: string }[] = [
  { value: "slowest", label: "Slowest first" },
  { value: "az", label: "A to Z" },
]

interface RowProps {
  hotspot: LiveHotspot
  rank: number | null // null in A to Z order, where a slowness rank would read as a list number
  className?: string
  isFocused: boolean
  onEnter: (hotspot: LiveHotspot, row: HTMLElement, byPointer: boolean) => void
  onLeave: () => void
}

function HotspotRow({ hotspot, rank, className, isFocused, onEnter, onLeave }: RowProps) {
  const rowRef = useRef<HTMLLIElement>(null)
  return (
    <li
      ref={rowRef}
      data-hotspot-id={hotspot.id}
      className={cn("group flex items-center pr-2 transition-colors duration-150", isFocused ? "bg-muted" : "hover:bg-muted/70", className)}
    >
      <Link
        href={`/hotspots/${hotspot.id}`}
        onMouseEnter={() => rowRef.current && onEnter(hotspot, rowRef.current, true)}
        onMouseLeave={onLeave}
        onFocus={() => rowRef.current && onEnter(hotspot, rowRef.current, false)}
        onBlur={onLeave}
        className={cn(
          "grid min-w-0 flex-1 items-center gap-x-2 py-2.5 pl-4 outline-offset-[-2px]",
          rank !== null ? "grid-cols-[1.75rem_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto]",
        )}
      >
        {rank !== null && <span className="readout text-[13px] text-muted-foreground">{rank}</span>}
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
          <span className="readout text-[15px] font-semibold">{formatPercent(hotspot.congestion_ratio)}</span>
          <LevelTag level={hotspot.level} className="text-[12px]" />
        </span>
      </Link>
      <StarButton id={hotspot.id} name={hotspot.name} className="ml-1 lg:opacity-60 lg:group-hover:opacity-100 focus-visible:opacity-100 aria-pressed:opacity-100" />
    </li>
  )
}

export function HotspotList({
  hotspots,
  matches,
  order,
  onOrderChange,
  isSearching,
  focusedId,
  onFocusChange,
}: {
  hotspots: LiveHotspot[] // every junction, slowest first: ranks count them all
  matches: LiveHotspot[] // the rows in display order
  order: ListOrder
  onOrderChange: (order: ListOrder) => void
  isSearching: boolean
  focusedId: string | null
  onFocusChange: (id: string | null) => void
}) {
  const { starredIds } = useStarred()
  const [showAll, setShowAll] = useState(false)
  const isCut = !showAll && !isSearching && matches.length > PHONE_ROWS
  const [peek, setPeek] = useState<{ hotspot: LiveHotspot; anchor: DOMRect } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const sectionRef = useRef<HTMLElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const hoveringListRef = useRef(false)

  useEffect(() => () => clearTimeout(timer.current), [])

  // When a marker is hovered on the map (desktop), gently bring its row into view inside the list.
  useEffect(() => {
    if (!focusedId || hoveringListRef.current || !window.matchMedia("(min-width: 1024px)").matches) return
    const list = listRef.current
    const row = list?.querySelector<HTMLElement>(`[data-hotspot-id="${CSS.escape(focusedId)}"]`)
    if (!list || !row) return
    const listRect = list.getBoundingClientRect()
    const rowRect = row.getBoundingClientRect()
    if (rowRect.top < listRect.top || rowRect.bottom > listRect.bottom) {
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      row.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" })
    }
  }, [focusedId])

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
    hoveringListRef.current = true
    onFocusChange(hotspot.id)
    clearTimeout(timer.current)
    if (!byPointer || !window.matchMedia("(hover: hover) and (min-width: 1024px)").matches) return
    timer.current = setTimeout(() => setPeek({ hotspot, anchor: row.getBoundingClientRect() }), PEEK_DELAY_MS)
  }

  function leave() {
    hoveringListRef.current = false
    onFocusChange(null)
    clearTimeout(timer.current)
    setPeek(null)
  }

  function toggleAll() {
    setShowAll(!showAll)
    // closing takes away the rows above the button: go back to the top of the list
    if (showAll) sectionRef.current?.scrollIntoView({ behavior: "instant" })
  }

  const hasStarred = matches.some((hotspot) => starredIds.includes(hotspot.id))
  const orderName = order === "az" ? "A to Z" : "slowest first"
  return (
    <section ref={sectionRef} className="flex min-h-0 scroll-mt-20 flex-col" aria-label={hasStarred ? `Junctions: starred, then ${orderName}` : `Junctions: ${orderName}`}>
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border pr-4 pl-3 text-[12px] text-muted-foreground">
        <Segmented label="Order" options={ORDERS} value={order} onChange={onOrderChange} size="sm" />
        <span className="text-right">{hasStarred ? "Starred on top" : "Speed vs empty road"}</span>
      </div>
      <ol ref={listRef} className="min-h-0 flex-1 divide-y divide-border lg:overflow-y-auto">
        {matches.length === 0 && (
          <li className="px-4 py-8 text-sm leading-6 text-soft">
            No junction matches that. TrafficFlow follows {hotspots.length} junctions; try a shorter name or an area.
          </li>
        )}
        {matches.map((hotspot, index) => (
          <HotspotRow
            key={hotspot.id}
            hotspot={hotspot}
            rank={order === "slowest" ? hotspots.indexOf(hotspot) + 1 : null}
            className={isCut && index >= PHONE_ROWS ? "max-lg:hidden" : undefined}
            isFocused={focusedId === hotspot.id}
            onEnter={enter}
            onLeave={leave}
          />
        ))}
      </ol>
      {!isSearching && matches.length > PHONE_ROWS && (
        <button
          type="button"
          className="btn btn-ghost h-12 w-full rounded-none border-t border-border lg:hidden"
          onClick={toggleAll}
        >
          {showAll ? `Show top ${PHONE_ROWS}` : `Show all ${matches.length} junctions`}
        </button>
      )}
      {peek && <JunctionPeek hotspot={peek.hotspot} anchor={peek.anchor} />}
    </section>
  )
}
