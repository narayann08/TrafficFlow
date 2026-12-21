/**
 * road-signs.tsx: two guide signs on posts at the riverfront in the home scene,
 * one pointing to West Ahmedabad and one to East, each with that side's live level:
 * the mean of its fresh readings. The side is which bank of the Sabarmati the
 * junction is on.
 */

import { Lamp } from "@/components/ui/lamp"
import { formatPercent } from "@/lib/format"
import { LEVELS, levelOf } from "@/lib/levels"
import type { Level, LiveHotspot } from "@/lib/types"
import { cn } from "@/lib/utils"

// The river, straightened: from Vasna barrage in the south to Subhash Bridge in the north.
const RIVER_SOUTH = { lat: 22.99, lon: 72.565 }
const RIVER_NORTH = { lat: 23.07, lon: 72.585 }

function isWestOfRiver(hotspot: LiveHotspot): boolean {
  const along = (hotspot.lat - RIVER_SOUTH.lat) / (RIVER_NORTH.lat - RIVER_SOUTH.lat)
  return hotspot.lon < RIVER_SOUTH.lon + along * (RIVER_NORTH.lon - RIVER_SOUTH.lon)
}

interface Side {
  name: string
  short: string
  count: number
  ratio: number | null // mean of the fresh readings on this side
  level: Level | null
}

function sideOf(name: string, short: string, hotspots: LiveHotspot[]): Side {
  const fresh = hotspots.filter((hotspot) => !hotspot.is_stale)
  const ratio = fresh.length > 0 ? fresh.reduce((sum, hotspot) => sum + hotspot.congestion_ratio, 0) / fresh.length : null
  return { name, short, count: hotspots.length, ratio, level: ratio == null ? null : levelOf(ratio) }
}

function SignArrow({ pointing }: { pointing: "left" | "right" }) {
  return (
    <svg viewBox="0 0 24 16" className={cn("h-3 w-auto shrink-0 sm:h-3.5", pointing === "left" && "-scale-x-100")} aria-hidden>
      <path d="M0 6h15V0l9 8-9 8v-6H0z" fill="currentColor" />
    </svg>
  )
}

function RoadSign({ side, pointing }: { side: Side; pointing: "left" | "right" }) {
  return (
    <div className="flex flex-col items-center">
      <div className="road-sign px-2.5 pt-2 pb-2 sm:px-3.5 sm:pt-2.5 sm:pb-2.5">
        <p className={cn("flex items-center gap-1.5 text-[13px] leading-4 font-semibold sm:gap-2 sm:text-[16px] sm:leading-5", pointing === "right" && "flex-row-reverse")}>
          <SignArrow pointing={pointing} />
          <span className="max-sm:hidden">{side.name}</span>
          <span className="sm:hidden">{side.short}</span>
        </p>
        <p className={cn("readout mt-1 flex items-center gap-1.5 text-[12px] leading-4 text-white/85 sm:text-[13px]", pointing === "right" && "justify-end")}>
          {side.level && side.ratio != null ? (
            <>
              <Lamp level={side.level} className="size-2" />
              <span>
                {LEVELS[side.level].label}, {formatPercent(side.ratio)}
                <span className="sr-only"> across {side.count} junctions</span>
              </span>
            </>
          ) : (
            <span>No fresh readings</span>
          )}
        </p>
      </div>
      <div className="flex w-3/5 justify-between" aria-hidden>
        <span className="h-5 w-[3px] bg-[var(--scene-post)] sm:h-8 sm:w-1" />
        <span className="h-5 w-[3px] bg-[var(--scene-post)] sm:h-8 sm:w-1" />
      </div>
    </div>
  )
}

/** Both signs, standing at the two ends of the riverfront wall. */
export function RoadSigns({ hotspots, className }: { hotspots: LiveHotspot[]; className?: string }) {
  const west = sideOf("West Ahmedabad", "West", hotspots.filter(isWestOfRiver))
  const east = sideOf("East Ahmedabad", "East", hotspots.filter((hotspot) => !isWestOfRiver(hotspot)))
  return (
    <div className={cn("pointer-events-none flex items-end justify-between", className)}>
      <RoadSign side={west} pointing="left" />
      <RoadSign side={east} pointing="right" />
    </div>
  )
}
