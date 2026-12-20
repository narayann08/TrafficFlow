"use client"

/**
 * plan/page.tsx: the trip planner. Pick up to 3 junctions on your route, a day and
 * a window; it shows the best and the busiest time to leave from the forecasts.
 * The route and window are remembered on this device. For today, half hours that
 * have already passed are skipped: the window starts at the next half hour.
 */

import { Clock, Route } from "lucide-react"
import { useState } from "react"
import { PageContainer, PageHeader } from "@/components/layout/page-container"
import { BestTimeResult } from "@/components/plan/best-time-result"
import { PlanForm } from "@/components/plan/plan-form"
import { CollectingDataCard } from "@/components/states/collecting-data-card"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { useBestTime, useLive } from "@/hooks/use-api"
import { useNowIst } from "@/hooks/use-now-ist"
import { usePlanChoice } from "@/hooks/use-plan-choice"
import { useTodayIst } from "@/hooks/use-today-ist"
import { ApiError } from "@/lib/api"
import { addDays, nextSlotTime } from "@/lib/dates"

function WindowPassed({ now, to, onTomorrow }: { now: string; to: string; onTomorrow: () => void }) {
  return (
    <EmptyCard
      icon={Clock}
      className="min-h-[320px] justify-center"
      title="This window has passed for today"
      message={`It's ${now} IST, and your window ends at ${to}. Choose a later window, or plan for tomorrow.`}
    >
      <button type="button" className="btn btn-secondary mt-5" onClick={onTomorrow}>
        Plan for tomorrow
      </button>
    </EmptyCard>
  )
}

function Result({ ids, date, from, to }: { ids: string[]; date: string; from: string; to: string }) {
  const { data, error, isLoading, mutate } = useBestTime(ids, date, from, to)
  if (ids.length === 0) {
    return (
      <EmptyCard
        icon={Route}
        className="min-h-[320px] justify-center"
        title="Add the junctions you pass"
        message="Pick one to three junctions on your route, and the best half hour to leave appears here, with the busiest one to avoid."
      />
    )
  }
  if (error instanceof ApiError && error.status === 409) return <CollectingDataCard />
  if (isLoading) return <LoadingCard lines={8} />
  if (error || !data) return <ErrorCard error={error} onRetry={() => mutate()} />
  return <BestTimeResult data={data} junctionCount={ids.length} />
}

export default function PlanPage() {
  const today = useTodayIst()
  const now = useNowIst()
  const [dayOffset, setDayOffset] = useState(0)
  const { choice, setChoice } = usePlanChoice()
  const live = useLive()
  const junctions = [...(live.data?.hotspots ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  const known = new Set(junctions.map((junction) => junction.id))
  const ids = choice.ids.filter((id) => known.has(id))
  // today, the window can't start before the next half hour
  const earliestToday = dayOffset === 0 && now ? nextSlotTime(now) : null
  const from = earliestToday && earliestToday > choice.from ? earliestToday : choice.from
  const hasPassed = from >= choice.to

  return (
    <PageContainer className="space-y-10">
      <PageHeader
        title="Plan a trip"
        lead="Choose the junctions on your route and when you could leave. TrafficFlow finds the half hour when they are expected to be freest."
      />
      {live.error ? (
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
            onChange={setChoice}
            today={today}
            dayOffset={dayOffset}
            onDayChange={setDayOffset}
            startsLater={from !== choice.from && !hasPassed ? from : null}
            hasPassed={hasPassed}
          />
          {hasPassed && now && ids.length > 0 ? (
            <WindowPassed now={now} to={choice.to} onTomorrow={() => setDayOffset(1)} />
          ) : (
            <Result ids={ids} date={addDays(today, dayOffset)} from={from} to={choice.to} />
          )}
        </div>
      )}
    </PageContainer>
  )
}
