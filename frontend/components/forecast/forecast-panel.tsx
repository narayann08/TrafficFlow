"use client"

/**
 * forecast-panel.tsx: the junction page's forecast (GET /api/forecast/{id}):
 * day chips (today + 6 days), the chart, hints, and what made the forecast.
 * Before there is enough data (409) it shows the collecting-data progress instead.
 */

import { useState } from "react"
import { ForecastChart, ForecastLegend } from "@/components/forecast/forecast-chart"
import { CollectingDataCard } from "@/components/states/collecting-data-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { LevelBadge } from "@/components/traffic/level-badge"
import { useForecast } from "@/hooks/use-api"
import { useTodayIst } from "@/hooks/use-today-ist"
import { ApiError } from "@/lib/api"
import { addDays, dayChipLabel, FORECAST_DAYS } from "@/lib/dates"
import { methodNote } from "@/lib/forecast-method"
import { formatPercent } from "@/lib/format"
import type { ForecastResponse } from "@/lib/types"
import { cn } from "@/lib/utils"

function DayChips({ today, offset, onChange }: { today: string; offset: number; onChange: (offset: number) => void }) {
  return (
    <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="group" aria-label="Forecast day">
      {Array.from({ length: FORECAST_DAYS }, (_, day) => (
        <button
          key={day}
          type="button"
          aria-pressed={day === offset}
          onClick={() => onChange(day)}
          className={cn(
            "whitespace-nowrap rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
            day === offset ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:text-foreground",
          )}
        >
          {dayChipLabel(addDays(today, day), today)}
        </button>
      ))}
    </div>
  )
}

/** The whole day as a table, for screen readers and anyone who prefers numbers. */
function ForecastTable({ data }: { data: ForecastResponse }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show as a table</summary>
      <div className="mt-3 max-h-72 overflow-y-auto rounded-xl border border-border">
        <table className="w-full text-left">
          <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Time (IST)</th>
              <th className="px-3 py-2 font-medium">Forecast</th>
              <th className="px-3 py-2 font-medium">Level</th>
              <th className="px-3 py-2 font-medium">Measured</th>
            </tr>
          </thead>
          <tbody className="readout">
            {data.slots.map((slot) => (
              <tr key={slot.slot_time} className="border-t border-border">
                <td className="px-3 py-1.5">{slot.local_time}</td>
                <td className="px-3 py-1.5">{formatPercent(slot.predicted_ratio)}</td>
                <td className="px-3 py-1.5">
                  <LevelBadge level={slot.level} />
                </td>
                <td className="px-3 py-1.5">{slot.actual_ratio === null ? "-" : formatPercent(slot.actual_ratio)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

function ForecastBody({ id, date }: { id: string; date: string }) {
  const { data, error, isLoading, mutate } = useForecast(id, date)
  if (isLoading) return <LoadingCard className="border-none bg-transparent p-0 shadow-none" lines={5} />
  if (error || !data) return <ErrorCard error={error} onRetry={() => mutate()} />
  const hasMeasured = data.slots.some((slot) => slot.actual_ratio !== null)
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <ForecastLegend hasMeasured={hasMeasured} />
        <ForecastChart slots={data.slots} />
      </div>
      {data.hints.length > 0 && (
        <ul className="space-y-1.5 rounded-xl bg-muted/60 p-4 text-sm">
          {data.hints.map((hint) => (
            <li key={hint} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
              {hint}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        {methodNote(data)} Percentages are speed compared with an empty road.
      </p>
      <ForecastTable data={data} />
    </div>
  )
}

export function ForecastPanel({ id }: { id: string }) {
  const today = useTodayIst()
  const [offset, setOffset] = useState(0)
  // one cheap request tells whether forecasts exist yet (409 = still collecting data)
  const probe = useForecast(id, today)
  if (probe.error instanceof ApiError && probe.error.status === 409) return <CollectingDataCard />

  return (
    <section className="panel space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Forecast</h2>
        {today && <DayChips today={today} offset={offset} onChange={setOffset} />}
      </div>
      {today ? (
        <ForecastBody id={id} date={addDays(today, offset)} />
      ) : (
        <LoadingCard className="border-none bg-transparent p-0 shadow-none" lines={5} />
      )}
    </section>
  )
}
