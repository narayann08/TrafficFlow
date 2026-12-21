"use client"

/**
 * home-hero.tsx: the top of the home page, centred. A one-line note on the newest
 * reading, the city's state in plain words with a live signal in the headline,
 * what TrafficFlow does in one sentence, and the two ways in: plan a trip, or find
 * a junction on the live map just below (components/home/live-stage.tsx).
 */

import Link from "next/link"
import { SignalHead } from "@/components/home/signal-head"
import { Lamp } from "@/components/ui/lamp"
import { formatIstTime } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveResponse } from "@/lib/types"

/** "Read at 12:30 pm from all 40 junctions": one sentence, not a row of meta fragments. */
function ReadingNote({ live }: { live: LiveResponse }) {
  const { level, hotspots_reporting: reporting } = live.city
  const total = live.hotspots.length
  const from = reporting === total ? `all ${total} junctions` : `${reporting} of ${total} junctions`
  return (
    <p className="inline-flex max-w-full items-center gap-2.5 rounded-full border border-border-strong bg-card px-4 py-1.5 text-[14px] text-soft shadow-[var(--shadow-sm)]">
      {level ? <Lamp level={level} /> : <span className="size-2 rounded-full bg-[var(--warning)]" aria-hidden />}
      <span className="readout">
        {!live.updated_at
          ? "Waiting for the first reading"
          : level
            ? `Read at ${formatIstTime(live.updated_at)} from ${from}`
            : `Readings delayed since ${formatIstTime(live.updated_at)}`}
      </span>
    </p>
  )
}

function Headline({ live }: { live: LiveResponse }) {
  const { name, level } = live.city
  if (!level) {
    return (
      <>
        {name} is <SignalHead level={null} /> waiting for a fresh reading.
      </>
    )
  }
  return (
    <>
      {name} is <SignalHead level={level} /> {LEVELS[level].cityPhrase}.
    </>
  )
}

export function HomeHero({ live }: { live: LiveResponse }) {
  const count = live.hotspots.length
  return (
    <section className="shell flex flex-col items-center pt-10 pb-10 text-center sm:pt-14 sm:pb-12 lg:pt-16 lg:pb-14">
      <ReadingNote live={live} />
      <h1 className="hero-title mt-7 sm:mt-8">
        <Headline live={live} />
      </h1>
      <p className="mt-6 max-w-[44rem] text-[17px] leading-7 text-balance text-soft sm:mt-7 sm:text-[20px] sm:leading-8">
        {/* one string: the compiler dropped the space after {count} when this was JSX text over two lines */}
        {`TrafficFlow reads ${count} of the city's busiest junctions every half hour, compares each with its usual week and forecasts the next seven days, so you know when to leave.`}
      </p>
      {/* on phones both buttons are full width, so they line up */}
      <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <Link href="/plan" className="btn btn-primary btn-lg justify-center">
          Plan when to leave
        </Link>
        <a href="#live-map" className="btn btn-secondary btn-lg justify-center">
          Find your junction
        </a>
      </div>
      <p className="mt-5 text-[13px] text-muted-foreground">Free, with no account. Every number comes from a real reading.</p>
    </section>
  )
}
