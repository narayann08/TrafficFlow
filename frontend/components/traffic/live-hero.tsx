/**
 * live-hero.tsx: the top of the Live page. A serif headline that says how the
 * city is moving, one supporting sentence and two actions. Every word that
 * describes traffic comes from GET /api/traffic/live.
 */

import Link from "next/link"
import { ArrowRight, ChevronRight } from "lucide-react"
import { formatIstDay, formatIstTime, formatPercent } from "@/lib/format"
import { LEVEL_ORDER, LEVELS } from "@/lib/levels"
import type { LiveResponse } from "@/lib/types"

const pillClass = "inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-[15px] font-medium transition-colors"

function Headline({ live }: { live: LiveResponse }) {
  const { name, level } = live.city
  if (!level) return <>No fresh readings for {name} right now.</>
  return (
    <>
      {name} is <em style={{ color: LEVELS[level].color }}>{LEVELS[level].cityPhrase}</em>.
    </>
  )
}

function Summary({ live }: { live: LiveResponse }) {
  const { average_ratio: ratio, hotspots_reporting: reporting } = live.city
  const slowest = live.hotspots[0]
  const flow = ratio == null ? "No junction has a fresh reading." : `Traffic is at ${formatPercent(ratio)} of free-flow speed, averaged over ${reporting} junctions.`
  return (
    <>
      {flow} Slowest right now: <span className="text-foreground">{slowest.name}</span> ({LEVELS[slowest.level].label}).
    </>
  )
}

/** Key for the colours used on the map and list, always with words. */
function LevelKey() {
  return (
    <ul className="mt-8 flex flex-wrap justify-center gap-2" aria-label="Congestion levels">
      {LEVEL_ORDER.map((level) => (
        <li key={level} className="flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-1 text-[13px] backdrop-blur">
          <span className="size-2 rounded-full" style={{ backgroundColor: LEVELS[level].color, boxShadow: `0 0 8px ${LEVELS[level].color}` }} aria-hidden />
          <span className="font-medium">{LEVELS[level].label}</span>
          <span className="text-muted-foreground">{LEVELS[level].description.toLowerCase()}</span>
        </li>
      ))}
    </ul>
  )
}

export function LiveHero({ live }: { live: LiveResponse }) {
  const slowest = live.hotspots[0]
  return (
    <section className="hero-lights">
      <div className="mx-auto max-w-4xl px-4 pb-14 pt-12 text-center sm:px-6 sm:pt-20">
        {live.updated_at && (
          <Link
            href="/about"
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
          >
            Readings from <span className="readout text-foreground">{formatIstTime(live.updated_at)}</span> IST,{" "}
            {formatIstDay(live.updated_at)}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
        <h1 className="display mt-6 text-[46px] text-balance sm:text-7xl lg:text-[92px]">
          <Headline live={live} />
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground sm:text-xl">
          <Summary live={live} />
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-2.5">
          <Link href={`/hotspots/${slowest.id}`} className={`${pillClass} bg-primary text-primary-foreground hover:bg-primary/85`}>
            Open the slowest junction <ChevronRight className="size-4" aria-hidden />
          </Link>
          <a href="#live-map" className={`${pillClass} bg-secondary hover:bg-secondary-hover`}>
            See the map <ChevronRight className="size-4" aria-hidden />
          </a>
        </div>
        <LevelKey />
        <p className="mt-5 text-[13px] text-muted-foreground">Traffic by TomTom · Weather by Open-Meteo · Map by OpenStreetMap</p>
      </div>
    </section>
  )
}
