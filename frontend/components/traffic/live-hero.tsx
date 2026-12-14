/**
 * live-hero.tsx: the top of the Live page. On the left a headline that says how
 * the city is moving, on the right the live city board. Every word that
 * describes traffic comes from GET /api/traffic/live.
 */

import Link from "next/link"
import { ArrowDown } from "lucide-react"
import { CityBoard } from "@/components/traffic/city-board"
import { formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveResponse } from "@/lib/types"

function Headline({ live }: { live: LiveResponse }) {
  const { name, level } = live.city
  if (!level) return <>No fresh readings for {name} right now.</>
  return (
    <>
      {name} is <span style={{ color: LEVELS[level].color }}>{LEVELS[level].cityPhrase}</span>.
    </>
  )
}

function Summary({ live }: { live: LiveResponse }) {
  const { average_ratio: ratio, hotspots_reporting: reporting } = live.city
  const slowest = live.hotspots[0]
  const flow = ratio == null ? "No junction has a fresh reading." : `On the slowest roads at ${reporting} junctions, traffic moves at ${formatPercent(ratio)} of free-flow speed on average.`
  return (
    <>
      {flow} Slowest right now: <span className="font-semibold text-foreground">{slowest.name}</span> ({LEVELS[slowest.level].label}).
    </>
  )
}

export function LiveHero({ live }: { live: LiveResponse }) {
  const slowest = live.hotspots[0]
  return (
    <section className="mx-auto grid max-w-7xl items-center gap-8 px-4 pb-16 pt-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16 lg:pb-24 lg:pt-16">
      <div>
        <h1 className="display text-[44px] text-balance sm:text-6xl xl:text-[76px]">
          <Headline live={live} />
        </h1>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground sm:mt-6">
          <Summary live={live} />
        </p>
        <div className="mt-6 flex flex-wrap gap-3 sm:mt-8">
          <a href="#live-map" className="btn btn-primary">
            See the live map <ArrowDown className="size-4" aria-hidden />
          </a>
          <Link href={`/hotspots/${slowest.id}`} className="btn btn-secondary">
            Slowest junction
          </Link>
        </div>
      </div>
      <CityBoard live={live} />
    </section>
  )
}
