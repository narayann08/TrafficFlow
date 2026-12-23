"use client"

/**
 * plan/page.tsx: the trip planner. Pick up to 3 junctions on your route, a day and
 * a window; it answers "leave at 7 am" from the forecasts, with the busiest time to
 * avoid. Before anything is chosen, it explains itself and offers a one-click start
 * (your starred junctions, or the slowest ones right now).
 * The route and window are remembered on this device. For today, half hours that
 * have already passed are skipped: the window starts at the next half hour.
 * On desktop the answer stays pinned beside the form; on a phone, where it sits
 * below the form, the page scrolls to it once a change you made has its answer.
 */

import { Clock } from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { PageContainer, PageHeader } from "@/components/layout/page-container"
import { BestTimeResult } from "@/components/plan/best-time-result"
import { PlanForm } from "@/components/plan/plan-form"
import { CollectingDataCard } from "@/components/states/collecting-data-card"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { useBestTime, useLive, useModel } from "@/hooks/use-api"
import { useNowIst } from "@/hooks/use-now-ist"
import { MAX_ROUTE_JUNCTIONS } from "@/hooks/use-plan-choice"
import { usePlanChoice } from "@/hooks/use-plan-choice"
import { useStarred } from "@/hooks/use-starred"
import { useTodayIst } from "@/hooks/use-today-ist"
import { ApiError } from "@/lib/api"
import { addDays, FORECAST_DAYS, formatLongDate, nextSlotTime } from "@/lib/dates"
import { clock } from "@/lib/format"
import { daysBetween, readPlanLink } from "@/lib/plan-link"
import { levelOf, routeNow } from "@/lib/levels"
import type { BestTimeOption, LiveHotspot } from "@/lib/types"
import { cn } from "@/lib/utils"

function WindowPassed({ now, to, onTomorrow }: { now: string; to: string; onTomorrow: () => void }) {
  return (
    <EmptyCard
      icon={Clock}
      className="min-h-[320px] justify-center"
      title="This window has passed for today"
      message={`It's ${clock(now)}, and your window ends at ${clock(to)}. Choose a later window, or plan for tomorrow.`}
    >
      <button type="button" className="btn btn-secondary mt-5" onClick={onTomorrow}>
        Plan for tomorrow
      </button>
    </EmptyCard>
  )
}

const HOW_IT_WORKS = [
  { title: "Add the junctions you pass", text: "Up to three, in the order you pass them, or pick the areas you go from and to and they are filled in. Each is measured on the main roads within 250\u00a0m of it." },
  { title: "Choose a day and when you could leave", text: "Any day from today to six days ahead, and the earliest and latest you could set off." },
  {
    title: "Every half hour is compared",
    text: "For each half hour you could leave, each junction's forecast is read at the time you would reach it, and a jam counts for the time it adds. You get the time to leave, the one to avoid and, for two or three junctions, how long the trip takes.",
  },
]

/** Where the forecasts come from, matching what the API is using right now. */
function ForecastSource() {
  const { data } = useModel()
  if (!data) return null
  const text =
    data.method === "model" && data.champion
      ? `Forecasts come from the ${data.champion.label} model, which learned from past readings, the weather forecast and holidays.`
      : data.method === "baseline"
        ? "Forecasts are the average of past readings at each junction and half hour, on the same kind of day: weekday, Saturday, or Sunday and holidays."
        : "Forecasts start once 3 days of readings are collected."
  return (
    <p className="mt-5 text-[13px] leading-5 text-muted-foreground">
      {text} Accidents and one-off events can&apos;t be forecast.{" "}
      <Link href="/model" className="link">
        How forecasts work
      </Link>
    </p>
  )
}

/** Shown before any junction is chosen: what the planner does, and a one-click start. */
function GettingStarted({ junctions, onStart }: { junctions: LiveHotspot[]; onStart: (ids: string[]) => void }) {
  const { starredIds } = useStarred()
  const known = new Set(junctions.map((junction) => junction.id))
  const starred = starredIds.filter((id) => known.has(id)).slice(0, MAX_ROUTE_JUNCTIONS)
  const slowest = [...junctions].sort((a, b) => a.congestion_ratio - b.congestion_ratio).slice(0, 2)

  return (
    <section className="panel p-5 sm:p-6" aria-labelledby="plan-how">
      <h2 id="plan-how" className="font-semibold">
        How it works
      </h2>
      <ol className="mt-4 space-y-4">
        {HOW_IT_WORKS.map((step, index) => (
          <li key={step.title} className="grid grid-cols-[24px_minmax(0,1fr)] gap-3">
            <span className="grid size-6 place-items-center rounded-full bg-muted text-[12px] font-semibold text-soft" aria-hidden>
              {index + 1}
            </span>
            <div>
              <p className="text-sm font-semibold">{step.title}</p>
              <p className="mt-0.5 text-[13px] leading-5 text-soft">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <ForecastSource />
      <div className="mt-6 border-t border-border pt-5">
        <p className="text-[13px] text-soft">Not sure where to start?</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {starred.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={() => onStart(starred)}>
              Use your {starred.length === 1 ? "starred junction" : `${starred.length} starred junctions`}
            </button>
          )}
          {slowest.length > 0 && (
            <button type="button" className={cn("btn h-auto min-h-10 py-2 text-left whitespace-normal", starred.length > 0 ? "btn-ghost" : "btn-secondary")} onClick={() => onStart(slowest.map((junction) => junction.id))}>
              Try {slowest.map((junction) => junction.name).join(" and ")}
            </button>
          )}
        </div>
        {slowest.length > 0 && <p className="mt-2 text-[12px] text-muted-foreground">The {slowest.length === 1 ? "slowest junction" : "two slowest junctions"} at the last reading</p>}
      </div>
    </section>
  )
}

/** The latest fresh readings of the chosen junctions, combined like the forecast: "right now". */
function liveRoute(hotspots: LiveHotspot[], ids: string[], emptyMinutes: number[]): BestTimeOption | null {
  const inOrder = ids.map((id) => hotspots.find((hotspot) => hotspot.id === id))
  const fresh = inOrder.filter((hotspot) => hotspot !== undefined && !hotspot.is_stale) as LiveHotspot[]
  if (fresh.length !== ids.length) return null // a missing junction would skew the figure
  const { minutes, ratio } = routeNow(fresh.map((hotspot) => hotspot.congestion_ratio), emptyMinutes)
  return { local_time: fresh[0].local_time, average_ratio: ratio, level: levelOf(ratio), arrival_minutes: minutes.map(Math.round) }
}

/** The answer starts in the upper part of the screen, so there is no need to scroll to it. */
function isInView(top: number): boolean {
  return top >= 0 && top < window.innerHeight * 0.6
}

function Result({
  ids,
  date,
  from,
  to,
  isToday,
  hotspots,
  revealOnReady,
}: {
  ids: string[]
  date: string
  from: string
  to: string
  isToday: boolean
  hotspots: LiveHotspot[]
  /** Bumped when the visitor changes the plan: on a phone, scroll to the answer once it's in. */
  revealOnReady: number
}) {
  const { data, error, isLoading, mutate } = useBestTime(ids, date, from, to)
  // While a changed route loads, the previous result is still held: never pair it with the new route.
  const stale = data !== undefined && (data.hotspots.length !== ids.length || data.hotspots.some((id, index) => id !== ids[index]))
  const isReady = !!data && !stale && !isLoading
  const anchor = useRef<HTMLDivElement>(null)
  const revealed = useRef(0)
  useEffect(() => {
    if (!isReady || revealOnReady === 0 || revealed.current === revealOnReady) return
    revealed.current = revealOnReady
    const box = anchor.current?.getBoundingClientRect()
    if (!box || window.matchMedia("(min-width: 1024px)").matches || isInView(box.top)) return
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    anchor.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" })
  }, [isReady, revealOnReady])

  if (error instanceof ApiError && error.status === 409) return <CollectingDataCard />
  if ((isLoading || stale) && !error) return <LoadingCard lines={8} />
  // an error only replaces the answer when there is none for this plan; a failed refresh keeps it
  if (!data || stale) return <ErrorCard error={error} onRetry={() => mutate()} />
  return (
    <div ref={anchor} className="scroll-mt-20">
      <BestTimeResult
        data={data}
        junctionCount={ids.length}
        isToday={isToday}
        share={{ ids, date, from, to }}
        names={ids.map((id) => hotspots.find((hotspot) => hotspot.id === id)?.name ?? id)}
        liveNow={isToday ? liveRoute(hotspots, ids, data.empty_minutes) : null}
      />
    </div>
  )
}

export default function PlanPage() {
  const today = useTodayIst()
  const now = useNowIst()
  const { choice, setChoice } = usePlanChoice()
  // counts the visitor's own changes, so the phone view scrolls to their answer (not on page load)
  const [changes, setChanges] = useState(0)
  // a plan someone sent as a link: validated against real junctions before saving locally
  const [shared] = useState(() => (typeof window === "undefined" ? null : readPlanLink(window.location.search)))
  const appliedShared = useRef(false)
  const [pickedOffset, setDayOffset] = useState<number | null>(null)
  const sharedOffset = shared?.date && today ? daysBetween(today, shared.date) : 0
  // a link to a day that has passed, or is too far ahead, opens on today and says so
  const canForecastShared = sharedOffset >= 0 && sharedOffset < FORECAST_DAYS
  const dayOffset = pickedOffset ?? (canForecastShared ? sharedOffset : 0)
  const live = useLive()
  const junctions = useMemo(
    () => [...(live.data?.hotspots ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [live.data?.hotspots],
  )
  const known = useMemo(() => new Set(junctions.map((junction) => junction.id)), [junctions])
  useEffect(() => {
    if (!shared || appliedShared.current || junctions.length === 0) return
    appliedShared.current = true
    const validIds = shared.ids.filter((id) => known.has(id))
    if (validIds.length > 0) {
      setChoice({ ids: validIds, from: shared.from, to: shared.to })
    }
  }, [shared, junctions.length, known, setChoice])
  /** After every change by the visitor. The shared link stays in the address until then, so a reload keeps its day. */
  function onChanged() {
    setChanges((count) => count + 1)
    if (window.location.search) window.history.replaceState(null, "", "/plan")
  }
  function pickDay(offset: number) {
    setDayOffset(offset)
    onChanged()
  }
  const ids = choice.ids.filter((id) => known.has(id))
  // today, the window can't start before the next half hour
  const earliestToday = dayOffset === 0 && now ? nextSlotTime(now) : null
  const from = earliestToday && earliestToday > choice.from ? earliestToday : choice.from
  const hasPassed = from >= choice.to

  return (
    <PageContainer className="space-y-10">
      <PageHeader
        title="When should I leave?"
        lead="Tell us which junctions your trip passes and when you could set off. You get the half hour when they should be freest, and the one to avoid."
      />
      {!live.data && live.error ? (
        <ErrorCard error={live.error} onRetry={() => live.mutate()} />
      ) : !live.data || !today ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[400px_minmax(0,1fr)]">
          <LoadingCard lines={7} />
          <LoadingCard lines={7} />
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start">
          <PlanForm
            junctions={junctions}
            choice={{ ...choice, ids }}
            onChange={(next) => {
              setChoice(next)
              onChanged()
            }}
            today={today}
            dayOffset={dayOffset}
            onDayChange={pickDay}
            startsLater={from !== choice.from && !hasPassed ? from : null}
            hasPassed={hasPassed}
            earliestToday={earliestToday}
          />
          <div className="lg:sticky lg:top-20">
            {shared?.date && !canForecastShared && pickedOffset === null && (
              <p className="mb-4 text-sm leading-6 text-warning">
                The plan you were sent is for {formatLongDate(shared.date)}, which can&apos;t be forecast now. This is the same trip today.
              </p>
            )}
            {ids.length === 0 ? (
              <GettingStarted
                junctions={junctions}
                onStart={(startIds) => {
                  setChoice({ ...choice, ids: startIds })
                  onChanged()
                }}
              />
            ) : hasPassed && now ? (
              <WindowPassed now={now} to={choice.to} onTomorrow={() => pickDay(1)} />
            ) : (
              <Result
                ids={ids}
                date={addDays(today, dayOffset)}
                from={from}
                to={choice.to}
                isToday={dayOffset === 0}
                hotspots={live.data.hotspots}
                revealOnReady={changes}
              />
            )}
          </div>
        </div>
      )}
    </PageContainer>
  )
}
