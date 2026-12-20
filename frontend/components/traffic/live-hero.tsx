/**
 * live-hero.tsx: the top of the Live page. On the left a headline that says how
 * the city is moving, on the right the live city board. Every word that
 * describes traffic comes from GET /api/traffic/live.
 */

import Link from "next/link"
import { ArrowDown } from "lucide-react"
import { CityBoard } from "@/components/traffic/city-board"
import { Lamp } from "@/components/ui/lamp"
import { formatIstDay, formatIstTime, formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveResponse } from "@/lib/types"

function Headline({ live }: { live: LiveResponse }) {
  const { name, level } = live.city
  if (!level) return <>No fresh readings for {name} right now</>
  return (
    <>
      {name} is {LEVELS[level].cityPhrase}
    </>
  )
}

function Summary({ live }: { live: LiveResponse }) {
  const { average_ratio: ratio, hotspots_reporting: reporting } = live.city
  const slowest = live.hotspots[0]
  if (ratio == null) return <>No junction has a fresh reading. The last known levels are below.</>
  return (
    <>
      Across {reporting} junctions, traffic moves at {formatPercent(ratio)} of free-flow speed. The slowest is{" "}
      <Link href={`/hotspots/${slowest.id}`} className="link">
        {slowest.name}
      </Link>
      , at {formatPercent(slowest.congestion_ratio)}.
    </>
  )
}

export function LiveHero({ live }: { live: LiveResponse }) {
  const { level } = live.city
  return (
    <section className="shell grid items-center gap-10 pt-10 pb-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-16 lg:pt-20 lg:pb-24">
      <div className="animate-rise">
        {live.updated_at && (
          <p className="readout flex items-center gap-2 text-[12px] text-muted-foreground">
            {level && <Lamp level={level} />}
            Reading of {formatIstTime(live.updated_at)} IST, {formatIstDay(live.updated_at)}
          </p>
        )}
        <h1 className="display mt-5 text-[40px] text-balance sm:text-[56px] xl:text-[64px]">
          <Headline live={live} />
        </h1>
        <p className="mt-5 max-w-[34rem] text-[17px] leading-7 text-pretty text-soft">
          <Summary live={live} />
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="#live-map" className="btn btn-primary btn-lg">
            Open the live map
            <ArrowDown className="size-4" strokeWidth={1.75} aria-hidden />
          </a>
          <Link href="/plan" className="btn btn-secondary btn-lg">
            Plan a trip
          </Link>
        </div>
      </div>
      <div className="animate-rise [animation-delay:60ms]">
        <CityBoard live={live} />
      </div>
    </section>
  )
}
