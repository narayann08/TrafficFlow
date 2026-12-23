"use client"

/**
 * what-it-does.tsx: the four steps behind the live map, in the order they happen,
 * told as one day in Ahmedabad: junctions are read from first light, compared with
 * their usual week through the day, forecast for the evening ahead, and checked at
 * night. Each step shows a small picture drawn from live data
 * (components/home/story-visuals.tsx), set in the city at that hour
 * (components/home/city-scene.tsx).
 */

import Link from "next/link"
import { MiniScene, type Phase } from "@/components/home/city-scene"
import { JunctionDiagram, RhythmStrip, RoutePreview, VerificationCard } from "@/components/home/story-visuals"
import type { LiveResponse } from "@/lib/types"

interface StepProps {
  number: number
  phase: Phase
  title: string
  description: string
  href: string
  cta: string
  visual: React.ReactNode
}

function Step({ number, phase, title, description, href, cta, visual }: StepProps) {
  return (
    <li className="flex flex-col overflow-hidden rounded-[22px] border border-border bg-card">
      <MiniScene phase={phase} className="rounded-none px-4 pt-5 pb-16 sm:px-8 sm:pt-8 sm:pb-[72px]">
        <div className="relative mx-auto max-w-[400px]">{visual}</div>
      </MiniScene>
      <div className="flex flex-1 flex-col p-5 sm:p-7">
        <div className="flex items-baseline gap-3">
          <span className="figure text-[28px] text-accent" aria-hidden>
            {number}
          </span>
          <h3 className="text-[20px] leading-7 font-medium tracking-[-0.01em]">{title}</h3>
        </div>
        <p className="mt-2 text-[15px] leading-6 text-soft">{description}</p>
        <p className="mt-auto pt-4">
          <Link href={href} className="link text-sm">
            {cta}
          </Link>
        </p>
      </div>
    </li>
  )
}

export function WhatTrafficFlowDoes({ live }: { live: LiveResponse }) {
  const slowest = live.hotspots[0]

  return (
    <section id="what-it-does" className="shell scroll-mt-20" aria-labelledby="steps-heading">
      <div className="grid gap-x-16 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
        <h2 id="steps-heading" className="display text-[30px] sm:text-[40px]">
          From a reading every half hour to a time to leave
        </h2>
        <p className="max-w-xl text-[15px] leading-6 text-soft">
          Four steps run behind the map, from first light to after dark. The first two happen every 30&nbsp;minutes, the forecast is made
          ahead for each day, and the check runs every night.
        </p>
      </div>

      <ol className="mt-10 grid gap-5 md:grid-cols-2">
        <Step
          number={1}
          phase="dawn"
          title="Read every junction"
          description={`Every 30\u00a0minutes, TrafficFlow measures how long each main road within 250\u00a0m of a junction takes to drive, compared with an empty road, and saves the weather alongside.`}
          href="/model#reading"
          cta="How a reading is made"
          visual={<JunctionDiagram live={live} />}
        />
        <Step
          number={2}
          phase="afternoon"
          title="Compare it with its usual week"
          description="A single figure rarely says whether today is unusual. Each junction builds up its own week, hour by hour, so you can see at once whether it's freer or slower than normal."
          href={slowest ? `/hotspots/${slowest.id}` : "/#live-map"}
          cta={slowest ? `See the week at ${slowest.name}` : "See a junction's week"}
          visual={<RhythmStrip />}
        />
        <Step
          number={3}
          phase="evening"
          title="Forecast the next seven days"
          description="Forecasts come from what each junction did before at the same time on the same kind of day, holidays included. Pick up to three junctions on your route and TrafficFlow finds the half hour when they're clearest."
          href="/plan"
          cta="Plan a trip"
          visual={<RoutePreview live={live} />}
        />
        <Step
          number={4}
          phase="night"
          title="Check every forecast"
          description="Each night, the day's forecasts are scored against what really happened. A trained model is only used if it beats a plain average of past weeks, and the score stays public."
          href="/model"
          cta="See how it's scored"
          visual={<VerificationCard />}
        />
      </ol>
    </section>
  )
}
