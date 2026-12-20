"use client"

/**
 * collecting-data-card.tsx: stands where a forecast can't be made yet (the API
 * answered 409) and says honestly how many days of data exist, from /api/health.
 * No fake forecast.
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
    <section className="panel space-y-4 p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">Forecast</h2>
        <p className="readout text-sm">
          <span className="text-accent">{daysCollected}</span>
          <span className="text-muted-foreground">/{minTrainingDays} days</span>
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
          <span
            key={day}
            className={`h-1.5 rounded-full ${day < daysCollected ? "bg-accent" : "bg-muted"}`}
          />
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        {isReady
          ? "Enough data collected. Forecasts will appear here soon."
          : `Forecasts start after the first 3 full days of real data; the ML model trains after ${minTrainingDays}. Collected so far: ${daysCollected} of ${minTrainingDays} days.`}
      </p>
    </section>
  )
}
