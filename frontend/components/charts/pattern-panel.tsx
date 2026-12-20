"use client"

/**
 * pattern-panel.tsx: "Typical week" section of the junction page, from
 * GET /api/traffic/{id}/pattern. Adds a one-line summary above the heatmap.
 */

import { MIN_RELIABLE_SAMPLES, PatternHeatmap } from "@/components/charts/pattern-heatmap"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { PATTERN_WEEKS, usePattern } from "@/hooks/use-api"
import { formatPercent } from "@/lib/format"
import type { PatternCell } from "@/lib/types"

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

/** "Usually slowest: Monday 18:00 at 45%", using only reliable cells if there are any. */
function busiestSummary(cells: PatternCell[]): React.ReactNode {
  const reliable = cells.filter((cell) => cell.samples >= MIN_RELIABLE_SAMPLES)
  const candidates = reliable.length > 0 ? reliable : cells
  const busiest = candidates.reduce((worst, cell) => (cell.average_ratio < worst.average_ratio ? cell : worst))
  const hour = String(busiest.hour).padStart(2, "0")
  return (
    <>
      Usually slowest on {DAY_NAMES[busiest.day_of_week]} at <span className="readout text-foreground">{hour}:00</span>, around{" "}
      <span className="readout text-foreground">{formatPercent(busiest.average_ratio)}</span> of free-flow speed
    </>
  )
}

export function PatternPanel({ id }: { id: string }) {
  const { data, error, isLoading, mutate } = usePattern(id)

  return (
    <section className="panel space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="font-medium">Typical week</h2>
        {data && (
          <p className="readout text-[12px] text-muted-foreground">
            {data.days_covered} {data.days_covered === 1 ? "day" : "days"} of readings, last {PATTERN_WEEKS} weeks, IST
          </p>
        )}
      </div>
      {data && data.cells.length > 0 && <p className="-mt-2 text-[13px] text-soft">{busiestSummary(data.cells)}</p>}
      {isLoading ? (
        <LoadingCard bare lines={5} />
      ) : error || !data ? (
        <ErrorCard error={error} onRetry={() => mutate()} />
      ) : data.cells.length === 0 ? (
        <EmptyCard title="No pattern yet" message="A typical week appears once readings have been collected for a few days." />
      ) : (
        <PatternHeatmap cells={data.cells} />
      )}
    </section>
  )
}
