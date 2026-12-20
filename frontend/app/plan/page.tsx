"use client"

/**
 * plan/page.tsx: the trip planner. Pick up to 3 junctions on your route, a day and
 * a window; it shows the best and the busiest time to leave from the forecasts.
 * The route and window are remembered on this device.
 */

import { useState } from "react"
import { PageContainer } from "@/components/layout/page-container"
import { BestTimeResult } from "@/components/plan/best-time-result"
import { PlanForm } from "@/components/plan/plan-form"
import { CollectingDataCard } from "@/components/states/collecting-data-card"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { useBestTime, useLive } from "@/hooks/use-api"
import { usePlanChoice } from "@/hooks/use-plan-choice"
import { useTodayIst } from "@/hooks/use-today-ist"
import { ApiError } from "@/lib/api"
import { addDays } from "@/lib/dates"

function Result({ ids, date, from, to }: { ids: string[]; date: string; from: string; to: string }) {
  const { data, error, isLoading, mutate } = useBestTime(ids, date, from, to)
  if (ids.length === 0) {
    return <EmptyCard title="Choose a junction" message="Add the junctions you pass on your trip, and the best time to leave appears here." />
  }
  if (error instanceof ApiError && error.status === 409) return <CollectingDataCard />
  if (isLoading) return <LoadingCard lines={6} />
  if (error || !data) return <ErrorCard error={error} onRetry={() => mutate()} />
  return <BestTimeResult data={data} junctionCount={ids.length} />
}

export default function PlanPage() {
  const today = useTodayIst()
  const [dayOffset, setDayOffset] = useState(0)
  const { choice, setChoice } = usePlanChoice()
  const live = useLive()
  const junctions = [...(live.data?.hotspots ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  const known = new Set(junctions.map((junction) => junction.id))
  const ids = choice.ids.filter((id) => known.has(id))

  return (
    <PageContainer className="space-y-8">
      <div className="max-w-3xl space-y-4 pt-4 sm:pt-8">
        <h1 className="display text-[40px] text-balance sm:text-6xl">Plan a trip</h1>
        <p className="text-lg leading-relaxed text-muted-foreground">
          Choose the junctions on your route and when you could leave. TrafficFlow finds the half hour when they are expected to be freest.
        </p>
      </div>
      {live.error ? (
        <ErrorCard error={live.error} onRetry={() => live.mutate()} />
      ) : !live.data || !today ? (
        <LoadingCard lines={6} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start">
          <PlanForm
            junctions={junctions}
            choice={{ ...choice, ids }}
            onChange={setChoice}
            today={today}
            dayOffset={dayOffset}
            onDayChange={setDayOffset}
          />
          <Result ids={ids} date={addDays(today, dayOffset)} from={choice.from} to={choice.to} />
        </div>
      )}
    </PageContainer>
  )
}
