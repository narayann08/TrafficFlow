/**
 * level-scale.tsx: explains the four congestion levels with live data. Every
 * junction is a dot on one scale from standstill (left) to free flow (right),
 * above the level it falls in. Data: GET /api/traffic/live.
 */

import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { formatPercent } from "@/lib/format"
import { LEVEL_ORDER, LEVELS, levelMaxRatio } from "@/lib/levels"
import type { LiveHotspot } from "@/lib/types"

const JAMMED_TO_FREE = [...LEVEL_ORDER].reverse()
const COLUMN_WIDTH = 0.025 // dots closer than this share a column and stack up

const PROMISES = [
  {
    title: "Real readings",
    text: "Speeds come from TomTom and are saved every 30 minutes. Where a reading is missing, the charts leave a gap.",
  },
  {
    title: "Age always shown",
    text: "The header of every page says how old the data is, and late readings are marked as delayed.",
  },
  {
    title: "No guessed forecasts",
    text: "Forecasts start only after 3 days of real readings, and are checked against what happened every day.",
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
    <div className="relative h-28" aria-hidden>
      {toColumns(hotspots).map(({ position, members }) => (
        <div key={position} className="absolute bottom-3 flex -translate-x-1/2 flex-col-reverse gap-1" style={{ left: `${position * 100}%` }}>
          {members.map((hotspot) => (
            <Link
              key={hotspot.id}
              href={`/hotspots/${hotspot.id}`}
              tabIndex={-1}
              title={`${hotspot.name}, ${formatPercent(hotspot.congestion_ratio)}`}
              className="block size-2.5 rounded-full ring-2 ring-card transition-transform duration-150 hover:scale-150 sm:size-3"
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
    <section className="shell py-16 lg:py-24">
      <div className="grid gap-x-16 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
        <h2 className="display text-[28px] sm:text-[36px]">What the colours mean</h2>
        <p className="max-w-xl text-[15px] leading-6 text-soft">
          Each dot is a junction right now, placed by how fast traffic moves compared with an empty road. Further left is slower.
        </p>
      </div>

      <div className="panel mt-10 p-5 sm:p-8">
        <Dots hotspots={hotspots} />
        <ul className="flex gap-1">
          {JAMMED_TO_FREE.map((level) => {
            const { label, description, fill, minRatio } = LEVELS[level]
            const maxRatio = levelMaxRatio(level)
            const count = hotspots.filter((hotspot) => hotspot.level === level).length
            return (
              <li key={level} className="min-w-0" style={{ flexGrow: maxRatio - minRatio, flexBasis: 0 }}>
                <span className="block h-1.5 rounded-full" style={{ backgroundColor: fill }} aria-hidden />
                <div className="mt-4 flex items-baseline justify-between gap-2 pr-2">
                  <p className="text-sm font-medium" style={{ color: LEVELS[level].color }}>
                    {label}
                  </p>
                  <p className="readout text-[13px] text-foreground">{count}</p>
                </div>
                <p className="truncate text-[13px] text-soft">{description}</p>
                <p className="readout mt-1 text-[11px] text-muted-foreground">
                  {Math.round(minRatio * 100)}–{formatPercent(maxRatio)}
                </p>
              </li>
            )
          })}
        </ul>
      </div>

      <dl className="mt-12 grid gap-8 md:grid-cols-3 md:gap-12">
        {PROMISES.map(({ title, text }, index) => (
          <div key={title} className="border-t border-border pt-5">
            <dt className="flex items-baseline gap-3 font-medium">
              <span className="readout text-[12px] text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
              {title}
            </dt>
            <dd className="mt-2 pl-8 text-sm leading-6 text-soft">{text}</dd>
          </div>
        ))}
      </dl>
      <Link href="/about" className="btn btn-ghost mt-8 -ml-4">
        Where the data comes from
        <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden />
      </Link>
    </section>
  )
}
