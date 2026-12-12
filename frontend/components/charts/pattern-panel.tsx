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

/** "Usually slowest: Monday 18:00 (avg 45%)", using only reliable cells if there are any. */
function busiestSummary(cells: PatternCell[]): string {
  const reliable = cells.filter((cell) => cell.samples >= MIN_RELIABLE_SAMPLES)
  const candidates = reliable.length > 0 ? reliable : cells
  const busiest = candidates.reduce((worst, cell) => (cell.average_ratio < worst.average_ratio ? cell : worst))
  const hour = String(busiest.hour).padStart(2, "0")
  return `Usually slowest: ${DAY_NAMES[busiest.day_of_week]} ${hour}:00 (avg ${formatPercent(busiest.average_ratio)} of free-flow speed).`
}

export function PatternPanel({ id }: { id: string }) {
  const { data, error, isLoading, mutate } = usePattern(id)

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-bold">Typical week (last {PATTERN_WEEKS} weeks)</h2>
        {data && (
          <p className="text-sm text-muted-foreground">
            Based on {data.days_covered} {data.days_covered === 1 ? "day" : "days"} of readings.
            {data.cells.length > 0 && ` ${busiestSummary(data.cells)}`}
          </p>
        )}
      </div>
      {isLoading ? (
        <LoadingCard className="border-none p-0" />
      ) : error || !data ? (
        <ErrorCard error={error} onRetry={() => mutate()} />
      ) : data.cells.length === 0 ? (
        <EmptyCard title="No pattern yet" message="A typical week appears once readings have been collected." />
      ) : (
        <PatternHeatmap cells={data.cells} />
      )}
    </section>
  )
}
