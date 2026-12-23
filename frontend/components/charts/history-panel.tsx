"use client"

/**
 * history-panel.tsx: "Recent readings" section (24 hours / 7 days) of the junction page:
 * range picker, one-line summary, and the HistoryChart (GET /api/traffic/{id}/history).
 */

import { useState } from "react"
import { HistoryChart } from "@/components/charts/history-chart"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { Segmented } from "@/components/ui/segmented"
import { useHistory } from "@/hooks/use-api"
import { formatIstDay, formatIstTime, formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { HistoryPoint } from "@/lib/types"

const RANGES = [
  { value: 24, label: "24 hours" },
  { value: 168, label: "7 days" },
]

/** Short text summary so the chart is understandable without seeing colours. */
function slowestSummary(points: HistoryPoint[]): React.ReactNode {
  const slowest = points.reduce((worst, point) => (point.congestion_ratio < worst.congestion_ratio ? point : worst))
  return (
    <>
      Slowest was {formatIstDay(slowest.fetched_at)} at {formatIstTime(slowest.fetched_at)}:{" "}
      <span className="readout font-semibold text-foreground">{formatPercent(slowest.congestion_ratio)}</span> ({LEVELS[slowest.level].label.toLowerCase()})
    </>
  )
}

function HistoryBody({ id, hours }: { id: string; hours: number }) {
  const { data, error, isLoading, mutate } = useHistory(id, hours)
  if (isLoading && !error) return <LoadingCard bare lines={6} className="py-4" />
  if (!data) return <ErrorCard error={error} onRetry={() => mutate()} />
  if (data.points.length === 0) {
    return <EmptyCard title="No readings in this period" message="Try the other time range, or check back after the next reading." />
  }
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-soft">{slowestSummary(data.points)}</p>
      <HistoryChart points={data.points} hours={hours} />
    </div>
  )
}

export function HistoryPanel({ id }: { id: string }) {
  const [hours, setHours] = useState(RANGES[0].value)
  return (
    <section className="panel space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Recent readings</h2>
        <Segmented label="Time range" options={RANGES} value={hours} onChange={setHours} size="sm" />
      </div>
      <HistoryBody id={id} hours={hours} />
    </section>
  )
}
