"use client"

/**
 * live-hero.tsx: the top of the Live page. On the left, how the city is moving
 * in plain words (from GET /api/traffic/live) and how that compares with a usual
 * day of the same weekday (GET /api/traffic/city/day); on the right, the city card.
 */

import Link from "next/link"
import { ArrowDown } from "lucide-react"
import { CityBoard } from "@/components/traffic/city-board"
import { useCityDay } from "@/hooks/use-api"
import { cityVsUsual, FIRM_USUAL_DAYS } from "@/lib/city-day"
import { formatIstTime, formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { CityDayResponse, LiveResponse } from "@/lib/types"
import { weekdayName } from "@/lib/usual"

function Headline({ live }: { live: LiveResponse }) {
  const { name, level } = live.city
  if (!level) return <>No fresh readings for {name} right now</>
  return (
    <>
      {name} is {LEVELS[level].cityPhrase}
    </>
  )
}

/** "That's 5 points slower than a usual Sunday at this time." or nothing, when there is no usual yet. */
function VersusUsual({ day }: { day: CityDayResponse | undefined }) {
  const comparison = day ? cityVsUsual(day) : null
  if (!day || !comparison) return null
  const weekday = weekdayName(day.day_of_week)
  // one earlier day is not "usual": say exactly what is compared
  const usualDay = day.usual_days < FIRM_USUAL_DAYS ? `the one earlier ${weekday} on record` : `a usual ${weekday}`
  const holiday = day.special_day ? <> Today is {day.special_day}, so it may not follow the usual pattern.</> : null
  if (comparison.tone === "usual")
    return (
      <>
        {" "}
        That&apos;s about the same as {usualDay} at this time.{holiday}
      </>
    )
  return (
    <>
      {" "}
      That&apos;s{" "}
      <span className="font-semibold" style={{ color: comparison.tone === "slower" ? "var(--level-high)" : "var(--level-low)" }}>
        {comparison.points} points {comparison.tone}
      </span>{" "}
      than {usualDay} at this time.{holiday}
    </>
  )
}

function Summary({ live }: { live: LiveResponse }) {
  const { data: day } = useCityDay()
  const { average_ratio: ratio, hotspots_reporting: reporting } = live.city
  const slowest = live.hotspots[0]
  if (ratio == null || !live.updated_at) return <>No junction has a fresh reading. The last known levels are below.</>
  return (
    <>
      At the {formatIstTime(live.updated_at)} reading, traffic at {reporting} junctions moved at {formatPercent(ratio)} of its
      free-flow speed.
      <VersusUsual day={day} /> The slowest was{" "}
      <Link href={`/hotspots/${slowest.id}`} className="link">
        {slowest.name}
      </Link>
      , at {formatPercent(slowest.congestion_ratio)}.
    </>
  )
}

export function LiveHero({ live }: { live: LiveResponse }) {
  return (
    <section className="shell grid items-center gap-10 pt-10 pb-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-16 lg:pt-16 lg:pb-24">
      <div className="animate-rise">
        <h1 className="display text-[42px] text-balance sm:text-[58px] xl:text-[68px]">
          <Headline live={live} />
        </h1>
        <p className="mt-6 max-w-[34rem] text-[18px] leading-8 text-pretty text-soft">
          <Summary live={live} />
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="#live-map" className="btn btn-primary btn-lg">
            See the live map
            <ArrowDown className="size-4" strokeWidth={2} aria-hidden />
          </a>
          <Link href="/plan" className="btn btn-secondary btn-lg">
            Find the best time to leave
          </Link>
        </div>
      </div>
      <div className="animate-rise [animation-delay:60ms]">
        <CityBoard live={live} />
      </div>
    </section>
  )
}
