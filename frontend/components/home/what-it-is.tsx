"use client"

/**
 * what-it-is.tsx: what TrafficFlow is, in one large sentence under the live map,
 * with three small live pictures set into the line: every junction as a dot in its
 * level colour, the usual day for today's weekday as hourly bars, and a clock at
 * the time in Ahmedabad now. Two short paragraphs then say how it differs from a
 * navigation app and what it keeps on your device.
 */

import { useCityDay } from "@/hooks/use-api"
import { useNowIst } from "@/hooks/use-now-ist"
import { LEVEL_ORDER, LEVELS } from "@/lib/levels"
import type { Level, LiveHotspot } from "@/lib/types"
import { weekdayName } from "@/lib/usual"

const DOT_COLUMNS = 10

/** Every junction as a dot, freest first, in rows of ten. */
function JunctionDots({ hotspots }: { hotspots: LiveHotspot[] }) {
  const sorted = [...hotspots].sort((a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level))
  const rows = Math.max(1, Math.ceil(sorted.length / DOT_COLUMNS))
  return (
    <svg viewBox={`0 0 ${DOT_COLUMNS * 8} ${rows * 8}`} className="h-[0.56em] w-auto" aria-hidden>
      {sorted.map((hotspot, index) => (
        <circle key={hotspot.id} cx={4 + (index % DOT_COLUMNS) * 8} cy={4 + Math.floor(index / DOT_COLUMNS) * 8} r="2.9" fill={LEVELS[hotspot.level].fill} />
      ))}
    </svg>
  )
}

/** The usual day for today's weekday (or today so far), one bar per hour, the hour's slowest half hour. */
function UsualBars() {
  const { data } = useCityDay()
  const slots = data && data.usual.length > 0 ? data.usual : (data?.today ?? [])
  const byHour = new Map<number, { ratio: number; level: Level }>()
  for (const slot of slots) {
    const hour = Number(slot.local_time.slice(0, 2))
    const known = byHour.get(hour)
    if (!known || slot.average_ratio < known.ratio) byHour.set(hour, { ratio: slot.average_ratio, level: slot.level })
  }
  return (
    <svg viewBox="0 0 96 32" className="h-[0.56em] w-auto" aria-hidden>
      {Array.from({ length: 24 }, (_, hour) => {
        const entry = byHour.get(hour)
        // 40% to 100% fills the height, so the dip at rush hour shows
        const height = entry ? 6 + Math.max(0, Math.min(1, (entry.ratio - 0.4) / 0.6)) * 26 : 6
        return (
          <rect
            key={hour}
            x={hour * 4}
            y={32 - height}
            width="3"
            height={height}
            rx="1"
            fill={entry ? LEVELS[entry.level].fill : "var(--border-strong)"}
          />
        )
      })}
    </svg>
  )
}

/** A clock face at the time in Ahmedabad now. */
function MiniClock() {
  const now = useNowIst()
  const hours = now ? Number(now.slice(0, 2)) % 12 : 10
  const minutes = now ? Number(now.slice(3)) : 10
  const minuteAngle = minutes * 6
  const hourAngle = hours * 30 + minutes / 2
  return (
    <svg viewBox="0 0 32 32" className="h-[0.6em] w-auto" aria-hidden>
      <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <line x1="16" y1="16" x2="16" y2="8.5" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" transform={`rotate(${hourAngle} 16 16)`} />
      <line x1="16" y1="16" x2="16" y2="5.5" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" transform={`rotate(${minuteAngle} 16 16)`} />
      <circle cx="16" cy="16" r="1.8" fill="currentColor" />
    </svg>
  )
}

export function WhatItIs({ hotspots }: { hotspots: LiveHotspot[] }) {
  return (
    <section className="shell" aria-labelledby="what-it-is-heading">
      <h2 id="what-it-is-heading" className="sr-only">
        What TrafficFlow is
      </h2>
      <p className="statement max-w-[22em]">
        TrafficFlow reads {hotspots.length} of Ahmedabad&apos;s busiest junctions{" "}
        <span className="statement-chip">
          <JunctionDots hotspots={hotspots} />
        </span>{" "}
        every half hour, learns each one&apos;s usual week{" "}
        <span className="statement-chip">
          <UsualBars />
        </span>{" "}
        and tells you the best time to leave{" "}
        <span className="statement-chip">
          <MiniClock />
        </span>
        .
      </p>
      <div className="mt-8 grid max-w-[1040px] gap-x-12 gap-y-5 text-[16px] leading-7 text-soft sm:mt-10 md:grid-cols-2">
        <p>
          A navigation app shows the jam you&apos;re already in. TrafficFlow keeps its own record of every half hour, so it can tell you
          whether today is unusual for a <Weekday /> and when tomorrow is likely to be quiet.
        </p>
        <p>
          It&apos;s free and needs no account. The junctions you star stay on your device, and every figure on the site comes from a real
          reading. When one is late, the site says so instead of guessing.
        </p>
      </div>
    </section>
  )
}

/** Today's weekday in Ahmedabad, once the city day has loaded. */
function Weekday() {
  const { data } = useCityDay()
  return <>{data ? weekdayName(data.day_of_week) : "weekday"}</>
}
