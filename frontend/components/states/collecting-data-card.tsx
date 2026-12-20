"use client"

/**
 * collecting-data-card.tsx: stands where a forecast can't be made yet (the API
 * answered 409) and says honestly how many days of data exist, from /api/health.
 * No fake forecast.
 */

import { useHealth } from "@/hooks/use-api"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { DayProgress } from "@/components/ui/day-progress"

export function CollectingDataCard() {
  const { data, error, isLoading, mutate } = useHealth()
  if (isLoading) return <LoadingCard lines={2} />
  if (error || !data?.data) return <ErrorCard error={error} onRetry={() => mutate()} />

  const { days_collected: daysCollected, min_training_days: minTrainingDays } = data.data
  const isReady = daysCollected >= minTrainingDays

  return (
    <section className="panel space-y-5 p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">Forecast</h2>
        <DayProgress.Count days={daysCollected} needed={minTrainingDays} />
      </div>
      <DayProgress days={daysCollected} needed={minTrainingDays} />
      <p className="text-sm leading-6 text-soft">
        {isReady
          ? "Enough data collected. Forecasts will appear here soon."
          : `Forecasts start after the first 3 full days of real data; the ML model trains after ${minTrainingDays}. Collected so far: ${daysCollected} of ${minTrainingDays} days.`}
      </p>
    </section>
  )
}
