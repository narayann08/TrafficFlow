"use client"

/**
 * history-panel.tsx: "Last 24 hours / Last 7 days" section of the junction page:
 * toggle, one-line summary, and the HistoryChart (GET /api/traffic/{id}/history).
 */

import { useState } from "react"
import { HistoryChart } from "@/components/charts/history-chart"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { useHistory } from "@/hooks/use-api"
import { formatIstDay, formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { HistoryPoint } from "@/lib/types"
import { cn } from "@/lib/utils"

const RANGES = [
  { hours: 24, label: "Last 24 hours" },
  { hours: 168, label: "Last 7 days" },
]

/** Short text summary so the chart is understandable without seeing colours. */
function slowestSummary(points: HistoryPoint[]): string {
  const slowest = points.reduce((worst, point) => (point.congestion_ratio < worst.congestion_ratio ? point : worst))
  const { label } = LEVELS[slowest.level]
  return `Slowest: ${formatIstDay(slowest.slot_time)} ${slowest.local_time}, at ${formatPercent(slowest.congestion_ratio)} of free-flow speed (${label}).`
}

function HistoryBody({ id, hours }: { id: string; hours: number }) {
  const { data, error, isLoading, mutate } = useHistory(id, hours)
  if (isLoading) return <LoadingCard className="border-none bg-transparent p-0 shadow-none" />
  if (error || !data) return <ErrorCard error={error} onRetry={() => mutate()} />
  if (data.points.length === 0) {
    return <EmptyCard title="No readings in this period" message="Try the other time range, or check back later." />
  }
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">{slowestSummary(data.points)}</p>
      <HistoryChart points={data.points} hours={hours} />
    </div>
  )
}

export function HistoryPanel({ id }: { id: string }) {
  const [hours, setHours] = useState(RANGES[0].hours)
  return (
    <section className="panel space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Congestion over time</h2>
        <div className="flex rounded-[10px] bg-muted p-1" role="group" aria-label="Time range">
          {RANGES.map((range) => (
            <button
              key={range.hours}
              type="button"
              aria-pressed={range.hours === hours}
              onClick={() => setHours(range.hours)}
              className={cn(
                "rounded-[6px] px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                range.hours === hours ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {range.label}
            </button>
          ))}
        </div>
      </div>
      <HistoryBody id={id} hours={hours} />
    </section>
  )
}
