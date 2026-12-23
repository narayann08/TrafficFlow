"use client"

/**
 * forecast-panel.tsx: the junction page's forecast (GET /api/forecast/{id}):
 * a day picker (today + 6 days), the busiest time beside the title, the chart,
 * hints, and what made the forecast.
 * Before there is enough data (409) it shows the collecting-data progress instead.
 */

import { ChevronRight, Info, TriangleAlert } from "lucide-react"
import { useState } from "react"
import { ForecastChart, ForecastLegend } from "@/components/forecast/forecast-chart"
import { CollectingDataCard } from "@/components/states/collecting-data-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { LevelTag } from "@/components/ui/lamp"
import { Segmented } from "@/components/ui/segmented"
import { useForecast } from "@/hooks/use-api"
import { useTodayIst } from "@/hooks/use-today-ist"
import { ApiError } from "@/lib/api"
import { addDays, dayChipLabel, FORECAST_DAYS } from "@/lib/dates"
import { methodNote, roughNote } from "@/lib/forecast-method"
import { clock, formatPercent } from "@/lib/format"
import type { ForecastResponse } from "@/lib/types"

/** The whole day as a table, for screen readers and anyone who prefers numbers. */
function ForecastTable({ data }: { data: ForecastResponse }) {
  return (
    <details className="group text-sm">
      <summary className="inline-flex list-none items-center gap-1.5 rounded-[6px] text-[13px] text-soft transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 transition-transform duration-150 group-open:rotate-90" strokeWidth={1.75} aria-hidden />
        Show as a table
      </summary>
      <div className="mt-3 max-h-80 overflow-y-auto rounded-[12px] border border-border">
        <table className="w-full text-left">
          <thead className="sticky top-0 border-b border-border bg-muted text-[12px] text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-normal">Time</th>
              <th className="px-4 py-2 text-right font-normal">Forecast</th>
              <th className="px-4 py-2 font-normal">Level</th>
              <th className="px-4 py-2 text-right font-normal">Measured</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.slots.map((slot) => (
              <tr key={slot.slot_time} className="transition-colors hover:bg-muted/60">
                <td className="readout px-4 py-2">{clock(slot.local_time)}</td>
                <td className="readout px-4 py-2 text-right">{formatPercent(slot.predicted_ratio)}</td>
                <td className="px-4 py-2">
                  <LevelTag level={slot.level} className="text-[12px]" />
                </td>
                <td className="readout px-4 py-2 text-right text-soft">{slot.actual_ratio === null ? "–" : formatPercent(slot.actual_ratio)}</td>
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
  if (isLoading && !error) return <LoadingCard bare lines={6} className="py-4" />
  if (!data) return <ErrorCard error={error} onRetry={() => mutate()} />
  const hasMeasured = data.slots.some((slot) => slot.actual_ratio !== null)
  const rough = roughNote(data)
  return (
    <div className="space-y-5">
      {rough && (
        <p className="flex items-center gap-2 text-[13px] text-warning">
          <TriangleAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
          {rough}
        </p>
      )}
      <div className="space-y-3">
        <ForecastLegend hasMeasured={hasMeasured} />
        <ForecastChart slots={data.slots} busiest={data.busiest} />
      </div>
      {data.hints.length > 0 && (
        <ul className="space-y-2 rounded-[12px] bg-muted/70 p-4 text-sm leading-6">
          {data.hints.map((hint) => (
            <li key={hint} className="flex gap-2.5">
              <Info className="mt-1 size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
              {hint}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <ForecastTable data={data} />
        <p className="max-w-md text-[12px] leading-5 text-muted-foreground">
          {methodNote(data)} Percentages are speed compared with an empty road.
        </p>
      </div>
    </div>
  )
}

/** "Busiest 6–8 pm": the page's most useful fact, so it sits beside the title. */
function BusiestTime({ id, date }: { id: string; date: string }) {
  const { data } = useForecast(id, date) // the same request as the body's, shared by SWR
  if (!data) return null
  return (
    <p className="text-[15px] text-soft">
      {data.busiest ? (
        <>
          Busiest <span className="font-semibold text-foreground">{data.busiest.replace(/ (am|pm)\b/g, "\u00a0$1")}</span>
        </>
      ) : (
        "Free flow expected all day"
      )}
    </p>
  )
}

export function ForecastPanel({ id }: { id: string }) {
  const today = useTodayIst()
  const [offset, setOffset] = useState(0)
  // one cheap request tells whether forecasts exist yet (409 = still collecting data)
  const probe = useForecast(id, today)
  if (probe.error instanceof ApiError && probe.error.status === 409) return <CollectingDataCard />
  const date = today ? addDays(today, offset) : null

  const days = today
    ? Array.from({ length: FORECAST_DAYS }, (_, day) => ({ value: day, label: dayChipLabel(addDays(today, day), today) }))
    : []

  return (
    <section className="panel space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="font-semibold">Forecast</h2>
          {date && <BusiestTime id={id} date={date} />}
        </div>
        {today && <Segmented label="Forecast day" options={days} value={offset} onChange={setOffset} size="sm" />}
      </div>
      {date ? <ForecastBody id={id} date={date} /> : <LoadingCard bare lines={6} />}
    </section>
  )
}
