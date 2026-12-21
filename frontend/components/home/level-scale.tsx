"use client"

/**
 * level-scale.tsx: explains the percentages and the four levels with live data.
 * Every junction is a dot on one scale from standstill (left) to free flow
 * (right), directly above one continuous four-band track (so dots stay aligned
 * on phones as well as desktop). Each level gets the same width (Jammed covers
 * 0-40% but is rarely reached), so junctions spread out instead of crowding.
 * Data: GET /api/traffic/live.
 */

import Link from "next/link"
import { useMemo, useState } from "react"
import { RoadStrip } from "@/components/home/city-scene"
import { LevelTag } from "@/components/ui/lamp"
import { formatPercent } from "@/lib/format"
import { LEVEL_ORDER, LEVELS, levelMaxRatio, levelOf } from "@/lib/levels"
import type { Level, LiveHotspot } from "@/lib/types"

const JAMMED_TO_FREE = [...LEVEL_ORDER].reverse()
const COLUMN_WIDTH = 0.02 // dots closer than this (share of the scale) share a column and stack up
const DOT_STEP_PX = 16
const MIN_PLOT_PX = 76

const EXAMPLE_TRIP_MIN = 10

/** How many vehicles each level's road strip carries: a couple at free flow, nose to tail when jammed. */
const STRIP_VEHICLES: Record<Level, number> = { low: 2, normal: 3, high: 5, heavy: 8 }

/**
 * What a level means for a 10-minute drive. The ratio is empty-road travel time
 * divided by travel time now, so a trip takes 10 / ratio minutes: 50% -> 20 min.
 */
function tripText(minRatio: number, maxRatio: number): string {
  const fastest = Math.round(EXAMPLE_TRIP_MIN / maxRatio)
  if (minRatio === 0) return `over ${fastest}\u00a0min`
  return `${fastest}–${Math.round(EXAMPLE_TRIP_MIN / minRatio)}\u00a0min`
}

/** Where a ratio sits on the scale (0 = left, 1 = right): each level takes a quarter. */
function scalePosition(ratio: number): number {
  const clamped = Math.min(0.999, Math.max(0, ratio))
  const level = levelOf(clamped)
  const { minRatio } = LEVELS[level]
  const within = (clamped - minRatio) / (levelMaxRatio(level) - minRatio)
  return (JAMMED_TO_FREE.indexOf(level) + within) / JAMMED_TO_FREE.length
}

/** Group junctions into narrow columns so dots at nearly the same place don't overlap. */
function toColumns(hotspots: LiveHotspot[]): { position: number; members: LiveHotspot[] }[] {
  const columns = new Map<number, LiveHotspot[]>()
  for (const hotspot of hotspots) {
    const column = Math.floor(scalePosition(hotspot.congestion_ratio) / COLUMN_WIDTH + 1e-9)
    columns.set(column, [...(columns.get(column) ?? []), hotspot])
  }
  return [...columns].map(([column, members]) => ({ position: (column + 0.5) * COLUMN_WIDTH, members }))
}

function Dots({ hotspots, onHover }: { hotspots: LiveHotspot[]; onHover: (hotspot: LiveHotspot | null) => void }) {
  const columns = useMemo(() => toColumns(hotspots), [hotspots])
  const tallest = columns.reduce((max, column) => Math.max(max, column.members.length), 1)
  const plotHeight = Math.max(MIN_PLOT_PX, tallest * DOT_STEP_PX + 16)

  return (
    <div className="relative" style={{ height: plotHeight }} aria-hidden onMouseLeave={() => onHover(null)}>
      {columns.map(({ position, members }) => (
        <div key={position} className="absolute bottom-3 flex -translate-x-1/2 flex-col-reverse gap-1" style={{ left: `${position * 100}%` }}>
          {members.map((hotspot) => (
            <Link
              key={hotspot.id}
              href={`/hotspots/${hotspot.id}`}
              tabIndex={-1}
              onMouseEnter={() => onHover(hotspot)}
              title={`${hotspot.name}, ${formatPercent(hotspot.congestion_ratio)}`}
              className="block size-2.5 rounded-full ring-2 ring-card transition-transform duration-150 hover:z-10 hover:scale-150 sm:size-3"
              style={{ backgroundColor: LEVELS[hotspot.level].fill, opacity: hotspot.is_stale ? 0.4 : 1 }}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

export function LevelScale({ hotspots }: { hotspots: LiveHotspot[] }) {
  const [hovered, setHovered] = useState<LiveHotspot | null>(null)

  return (
    <section id="levels" className="shell scroll-mt-20">
      <div className="grid gap-x-16 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
        <h2 className="display text-[28px] sm:text-[36px]">What the percentages mean</h2>
        <p className="max-w-xl text-[15px] leading-6 text-soft">
          Every figure compares traffic now with an empty road. At 50%, a drive through the junction takes twice as long as it would
          with nobody else around. Each dot below is a junction right now; further left is slower.
        </p>
      </div>

      <div className="panel mt-8 p-5 sm:p-8">
        <div className="flex min-h-5 items-center justify-between gap-3 text-[13px] text-muted-foreground" aria-hidden>
          {hovered ? (
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-foreground">
              <span className="font-semibold">{hovered.name}</span>
              <span className="readout text-soft">{formatPercent(hovered.congestion_ratio)}</span>
              <LevelTag level={hovered.level} className="text-[12px]" />
            </p>
          ) : (
            <p className="hidden sm:block">Point at any dot to see which junction it is</p>
          )}
        </div>

        <Dots hotspots={hotspots} onHover={setHovered} />

        {/* One continuous 4-band track directly under the dots at every screen width */}
        <div className="flex gap-1" aria-hidden>
          {JAMMED_TO_FREE.map((level) => (
            <span key={level} className="h-2 flex-1 rounded-full" style={{ backgroundColor: LEVELS[level].fill }} />
          ))}
        </div>

        <ul className="mt-5 grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-4 sm:gap-4">
          {JAMMED_TO_FREE.map((level) => {
            const { minRatio } = LEVELS[level]
            const maxRatio = levelMaxRatio(level)
            const count = hotspots.filter((hotspot) => hotspot.level === level).length
            return (
              <li key={level} className="min-w-0">
                <RoadStrip count={STRIP_VEHICLES[level]} seed={JAMMED_TO_FREE.indexOf(level) + 3} className="mb-3 block h-auto w-full" />
                <div className="flex items-baseline justify-between gap-2">
                  <LevelTag level={level} className="text-sm" />
                  <p className="readout text-[13px] text-muted-foreground">{count} now</p>
                </div>
                <p className="readout mt-1 text-[13px] text-soft">
                  {minRatio === 0 ? `Under ${formatPercent(maxRatio)}` : `${Math.round(minRatio * 100)}–${formatPercent(maxRatio)}`}
                </p>
                <p className="mt-1.5 text-[13px] leading-5 text-muted-foreground">
                  A {EXAMPLE_TRIP_MIN}-minute drive takes <span className="readout font-semibold text-foreground">{tripText(minRatio, maxRatio)}</span>
                </p>
              </li>
            )
          })}
        </ul>
      </div>

      <Link href="/model#sources" className="link mt-6 inline-block text-sm">
        Where the data comes from
      </Link>
    </section>
  )
}
