"use client"

/**
 * live-hero.tsx: the hero stage at the top of the Live page. On the left: a live
 * freshness pill, the city's state in plain words with its WCAG-AA signal colour,
 * how today compares with a usual day of the same weekday, primary actions, and
 * one-tap quick jumps to the slowest junctions right now. On the right: CityBoard.
 */

import { ArrowDown, ArrowRight } from "lucide-react"
import Link from "next/link"
import { CityBoard } from "@/components/traffic/city-board"
import { Lamp } from "@/components/ui/lamp"
import { SeparatorDot } from "@/components/ui/separator-dot"
import { useCityDay } from "@/hooks/use-api"
import { cityVsUsual, FIRM_USUAL_DAYS } from "@/lib/city-day"
import { clock, formatIstTime, formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { CityDayResponse, LiveResponse } from "@/lib/types"
import { weekdayName } from "@/lib/usual"

function StatusPill({ live }: { live: LiveResponse }) {
  const { level, hotspots_reporting: reporting } = live.city
  const updated = live.updated_at ? `${formatIstTime(live.updated_at)} reading` : "Waiting for reading"
  return (
    <div className="inline-flex max-w-full flex-wrap items-center gap-y-1 rounded-full border border-border-strong bg-card px-3 py-1.5 text-[13px] text-soft shadow-[var(--shadow-sm)]">
      {level ? (
        <span className="inline-flex items-center gap-2 font-medium" style={{ color: LEVELS[level].color }}>
          <Lamp level={level} />
          {LEVELS[level].label}
        </span>
      ) : (
        <span className="font-medium text-warning">Readings delayed</span>
      )}
      <SeparatorDot />
      <span className="readout text-foreground">{updated}</span>
      <SeparatorDot className="max-sm:hidden" />
      <span className="readout max-sm:hidden">
        {reporting} of {live.hotspots.length} junctions
      </span>
    </div>
  )
}

function Headline({ live }: { live: LiveResponse }) {
  const { name, level } = live.city
  if (!level) return <>No fresh readings for {name} right now.</>
  return (
    <>
      {name} is{" "}
      <span style={{ color: LEVELS[level].color }}>{LEVELS[level].cityPhrase}.</span>
    </>
  )
}

/**
 * "about the same as last Sunday at 7 pm" / "6 points slower than a usual Sunday at
 * 7 pm": how the city compares, or null when there is no usual yet.
 */
function versusUsual(day: CityDayResponse | undefined): React.ReactNode {
  const comparison = day ? cityVsUsual(day) : null
  if (!day || !comparison) return null
  const weekday = weekdayName(day.day_of_week)
  const usualDay = `${day.usual_days < FIRM_USUAL_DAYS ? "last" : "a usual"} ${weekday} at ${clock(comparison.time)}`
  if (comparison.tone === "usual") return <>about the same as {usualDay}</>
  return (
    <>
      <span className="font-semibold" style={{ color: comparison.tone === "slower" ? "var(--level-high)" : "var(--level-low)" }}>
        {comparison.points} points {comparison.tone}
      </span>{" "}
      than {usualDay}
    </>
  )
}

function Summary({ live }: { live: LiveResponse }) {
  const { data: day } = useCityDay()
  const { average_ratio: ratio, hotspots_reporting: reporting } = live.city
  if (ratio == null || !live.updated_at) return <>No junction has a fresh reading right now. The last known levels are shown below.</>
  const versus = versusUsual(day)
  return (
    <>
      {versus ? (
        <>Traffic across {reporting} junctions is {versus}.</>
      ) : (
        <>
          Across {reporting} junctions, traffic is moving at {formatPercent(ratio)} of empty-road speed.
        </>
      )}
      {day?.special_day && <> Today is {day.special_day}, so it may differ from the usual pattern.</>}{" "}
      Compare with a typical week, or check when it&apos;s best to leave over the next 7&nbsp;days.
    </>
  )
}

function ProductHighlights({ junctionCount }: { junctionCount: number }) {
  const items = [
    {
      title: `${junctionCount} junctions`,
      text: "Main roads within 250\u00a0m, read every 30\u00a0min.",
      href: "/#what-it-does",
    },
    {
      title: "7-day forecasts",
      text: "Compare every half hour before you leave.",
      href: "/plan",
    },
    {
      title: "Checked nightly",
      text: "Graded openly against real readings.",
      href: "/model",
    },
  ]

  return (
    <div className="mt-8 border-t border-border pt-6">
      <ul className="grid gap-4 sm:grid-cols-3 sm:gap-5">
        {items.map((item) => (
          <li key={item.title}>
            <Link href={item.href} className="group block rounded-[8px] transition-colors">
              <p className="readout text-sm font-semibold text-foreground transition-colors group-hover:text-accent">{item.title}</p>
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">{item.text}</p>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-5 flex flex-wrap items-center gap-y-1 text-[12px] text-muted-foreground">
        <span>Real TomTom &amp; Open-Meteo readings</span>
        <SeparatorDot />
        <span>All times IST</span>
        <SeparatorDot />
        <span>No account needed</span>
      </p>
    </div>
  )
}

export function LiveHero({ live }: { live: LiveResponse }) {
  return (
    <section className="hero-stage border-b border-border">
      <div className="shell grid items-center gap-10 py-10 sm:py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-16 lg:py-16">
        <div className="animate-rise">
          <StatusPill live={live} />
          <h1 className="display mt-5 text-[42px] text-balance sm:text-[56px] xl:text-[64px]">
            <Headline live={live} />
          </h1>
          <p className="mt-5 max-w-[34rem] text-[17px] leading-7 text-pretty text-soft sm:text-[18px] sm:leading-8">
            <Summary live={live} />
          </p>
          {/* on phones both buttons are full width, so they line up */}
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a href="#live-map" className="btn btn-primary btn-lg justify-center">
              See the live map
              <ArrowDown className="size-4" strokeWidth={2} aria-hidden />
            </a>
            <Link href="/plan" className="btn btn-secondary btn-lg justify-center">
              Plan when to leave
              <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden />
            </Link>
          </div>
          <ProductHighlights junctionCount={live.hotspots.length} />
        </div>
        <div className="animate-rise [animation-delay:60ms]">
          <CityBoard live={live} />
        </div>
      </div>
    </section>
  )
}
