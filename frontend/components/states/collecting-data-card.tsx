"use client"

/**
 * collecting-data-card.tsx: stands where the forecast will go (Phase 6) and says
 * honestly how many days of data exist, from /api/health. No fake forecast.
 */

import { Hourglass } from "lucide-react"
import { useHealth } from "@/hooks/use-api"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"

export function CollectingDataCard() {
  const { data, error, isLoading, mutate } = useHealth()
  if (isLoading) return <LoadingCard lines={2} />
  if (error || !data?.data) return <ErrorCard error={error} onRetry={() => mutate()} />

  const { days_collected: daysCollected, min_training_days: minTrainingDays } = data.data
  const progress = Math.min(1, daysCollected / minTrainingDays)
  const isReady = daysCollected >= minTrainingDays

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-start gap-3">
        <Hourglass className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
        <div className="w-full space-y-3">
          <div>
            <h2 className="font-semibold">Forecast</h2>
            <p className="text-sm text-muted-foreground">
              {isReady
                ? `Enough data collected (${daysCollected} days). Forecasts will appear here soon.`
                : `Forecasts start after ${minTrainingDays} days of data. Collecting data: ${daysCollected} of ${minTrainingDays} days.`}
            </p>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={minTrainingDays}
            aria-valuenow={daysCollected}
            aria-label="Days of data collected"
          >
            <div className="h-full rounded-full bg-accent" style={{ width: `${progress * 100}%` }} />
          </div>
        </div>
      </div>
    </section>
  )
}
