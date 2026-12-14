/**
 * level-scale.tsx: explains the four congestion levels with live data. Every
 * junction is a dot on one scale from standstill (left) to free flow (right),
 * above the level it falls in. Data: GET /api/traffic/live.
 */

import Link from "next/link"
import { formatPercent } from "@/lib/format"
import { LEVEL_ORDER, LEVELS, levelMaxRatio } from "@/lib/levels"
import type { LiveHotspot } from "@/lib/types"

const JAMMED_TO_FREE = [...LEVEL_ORDER].reverse()
const COLUMN_WIDTH = 0.04 // dots closer than this share a column and stack up

const PROMISES = [
  {
    title: "Real readings",
    text: "Speeds come from TomTom and are saved every 30 minutes. Where a reading is missing, the charts leave a gap.",
  },
  {
    title: "Age always shown",
    text: "The top of every page says how old the data is, and late readings are marked as delayed.",
  },
  {
    title: "No guessed forecasts",
    text: "Forecasts start only after 14 days of real readings. Until then, you see what was measured.",
  },
]

/** Group junctions into narrow columns so dots at nearly the same ratio don't overlap. */
function toColumns(hotspots: LiveHotspot[]): { position: number; members: LiveHotspot[] }[] {
  const columns = new Map<number, LiveHotspot[]>()
  for (const hotspot of hotspots) {
    const ratio = Math.min(0.999, Math.max(0, hotspot.congestion_ratio))
    const column = Math.floor(ratio / COLUMN_WIDTH + 1e-9)
    columns.set(column, [...(columns.get(column) ?? []), hotspot])
  }
  return [...columns].map(([column, members]) => ({ position: (column + 0.5) * COLUMN_WIDTH, members }))
}

function Dots({ hotspots }: { hotspots: LiveHotspot[] }) {
  return (
    <div className="relative h-24" aria-hidden>
      {toColumns(hotspots).map(({ position, members }) => (
        <div key={position} className="absolute bottom-2 flex -translate-x-1/2 flex-col-reverse gap-1" style={{ left: `${position * 100}%` }}>
          {members.map((hotspot) => (
            <span
              key={hotspot.id}
              title={`${hotspot.name}, ${formatPercent(hotspot.congestion_ratio)}`}
              className="size-3 rounded-full sm:size-3.5"
              style={{ backgroundColor: LEVELS[hotspot.level].fill, opacity: hotspot.is_stale ? 0.4 : 1 }}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

export function LevelScale({ hotspots }: { hotspots: LiveHotspot[] }) {
  return (
    <section className="border-y border-border bg-card">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
        <h2 className="display text-4xl sm:text-5xl">What the colours mean</h2>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Each dot is a junction right now, placed by how fast its slowest roads move compared with an empty road. Further left is slower.
        </p>

        <div className="mt-6">
          <Dots hotspots={hotspots} />
          <ul className="flex gap-0.5">
            {JAMMED_TO_FREE.map((level) => {
              const { label, description, fill, minRatio } = LEVELS[level]
              const maxRatio = levelMaxRatio(level)
              const count = hotspots.filter((hotspot) => hotspot.level === level).length
              return (
                <li key={level} className="min-w-0" style={{ flexGrow: maxRatio - minRatio, flexBasis: 0 }}>
                  <span className="block h-3 rounded-[4px]" style={{ backgroundColor: fill }} aria-hidden />
                  <p className="mt-3 font-semibold">{label}</p>
                  <p className="text-[13px] text-muted-foreground sm:text-[15px]">{description}</p>
                  <p className="readout mt-1 text-xs text-muted-foreground sm:text-[13px]">
                    {Math.round(minRatio * 100)} to {formatPercent(maxRatio)}
                  </p>
                  <p className="readout mt-3 text-[13px] font-semibold sm:text-[15px]">{count} now</p>
                </li>
              )
            })}
          </ul>
        </div>

        <dl className="mt-12 grid gap-8 border-t border-border pt-10 md:grid-cols-3 md:gap-12">
          {PROMISES.map(({ title, text }) => (
            <div key={title}>
              <dt className="font-semibold">{title}</dt>
              <dd className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
        <Link href="/about" className="mt-8 inline-block font-semibold text-accent underline-offset-4 hover:underline">
          Where the data comes from
        </Link>
      </div>
    </section>
  )
}
