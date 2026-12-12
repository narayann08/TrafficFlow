"use client"

/**
 * collecting-data-card.tsx: stands where the forecast will go (Phase 6) and says
 * honestly how many days of data exist, from /api/health. No fake forecast.
 */

import { useHealth } from "@/hooks/use-api"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"

export function CollectingDataCard() {
  const { data, error, isLoading, mutate } = useHealth()
  if (isLoading) return <LoadingCard lines={2} />
  if (error || !data?.data) return <ErrorCard error={error} onRetry={() => mutate()} />

  const { days_collected: daysCollected, min_training_days: minTrainingDays } = data.data
  const isReady = daysCollected >= minTrainingDays

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h2 className="font-bold">Forecast</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {isReady
            ? `Enough data collected (${daysCollected} days). Forecasts will appear here soon.`
            : `Forecasts start after ${minTrainingDays} days of real data. Collecting data: ${daysCollected} of ${minTrainingDays} days.`}
        </p>
      </div>
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${minTrainingDays}, minmax(0, 1fr))` }}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={minTrainingDays}
        aria-valuenow={daysCollected}
        aria-label="Days of data collected"
      >
        {Array.from({ length: minTrainingDays }, (_, day) => (
          <span key={day} className={`h-2 rounded-full ${day < daysCollected ? "bg-primary" : "bg-muted"}`} />
        ))}
      </div>
    </section>
  )
}
