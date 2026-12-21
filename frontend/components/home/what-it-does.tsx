"use client"

/**
 * what-it-does.tsx: visual storytelling section on the Live page explaining what
 * TrafficFlow actually does behind the live map—measuring 250 m around 40
 * junctions, learning each junction's weekly rhythm, forecasting 7 days ahead for
 * trip planning, and grading every prediction publicly against real readings.
 */

import { ArrowRight } from "lucide-react"
import Link from "next/link"
import { JunctionDiagram, RhythmStrip, RoutePreview, VerificationCard } from "@/components/home/story-visuals"
import type { LiveResponse } from "@/lib/types"

interface StoryCardProps {
  title: string
  description: string
  href: string
  cta: string
  visual: React.ReactNode
}

function StoryCard({ title, description, href, cta, visual }: StoryCardProps) {
  return (
    <article className="panel flex flex-col justify-between gap-5 p-5 sm:p-6">
      <div className="space-y-5">
        {visual}
        <div>
          <h3 className="text-[18px] font-semibold leading-6 tracking-[-0.01em]">{title}</h3>
          <p className="mt-2 text-sm leading-6 text-soft">{description}</p>
        </div>
      </div>
      <div>
        <Link href={href} className="link inline-flex items-center gap-1.5 text-sm">
          {cta}
          <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden />
        </Link>
      </div>
    </article>
  )
}

export function WhatTrafficFlowDoes({ live }: { live: LiveResponse }) {
  const slowest = live.hotspots[0]

  return (
    <section id="what-it-does" className="shell scroll-mt-20" aria-labelledby="story-heading">
      <div className="grid gap-x-16 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <p className="text-[13px] font-medium text-accent">What TrafficFlow does</p>
          <h2 id="story-heading" className="display mt-2 text-[28px] sm:text-[36px]">
            Built to show the pattern, not just the jam.
          </h2>
        </div>
        <p className="max-w-xl text-[15px] leading-6 text-soft">
          Navigation apps tell you what&apos;s jammed right now. TrafficFlow records Ahmedabad every half hour, learns each junction&apos;s
          weekly rhythm, forecasts the days ahead, and checks its own accuracy openly.
        </p>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <StoryCard
          title={"Every main road within 250\u00a0m, read every 30\u00a0minutes"}
          description={"Instead of one GPS dot, each junction scores the real travel time across every main approach within 250\u00a0m alongside live city weather—and flags the slowest quarter of roads so one jammed arm never hides."}
          href="/about"
          cta="How a reading is made"
          visual={<JunctionDiagram live={live} />}
        />
        <StoryCard
          title="Weighed against each junction's typical week"
          description="A single number rarely tells you if today is unusual. TrafficFlow builds a 7×24 weekday rhythm for every junction so you see right away whether traffic is freer or slower than normal for this hour."
          href={slowest ? `/hotspots/${slowest.id}` : "/#live-map"}
          cta={slowest ? `Inspect ${slowest.name}` : "Inspect a junction"}
          visual={<RhythmStrip />}
        />
        <StoryCard
          title="Compare every half hour before you leave"
          description="Pick up to three junctions on your drive—or choose the areas you travel between—and pick your window. TrafficFlow reads each junction's forecast at the time you would reach it and highlights when to leave."
          href="/plan"
          cta="Plan a trip"
          visual={<RoutePreview live={live} />}
        />
        <StoryCard
          title="Forecasts checked against reality, every night"
          description="Every day's forecasts are saved at midnight and scored against what actually happened the next morning. Four models compete on unseen days, and the unedited accuracy score stays public."
          href="/model"
          cta="See how the models work"
          visual={<VerificationCard />}
        />
      </div>
    </section>
  )
}
