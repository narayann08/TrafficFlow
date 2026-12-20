"use client"

/**
 * accuracy-panel.tsx: "Were we right?" (GET /api/model/accuracy). Every day's
 * forecasts are saved at midnight and checked against the readings the next day;
 * this shows how often the level was right, next to the simple baseline.
 */

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { formatPoints, formatShare } from "@/components/model/model-card"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { useAccuracy } from "@/hooks/use-api"
import type { AccuracyDay } from "@/lib/types"

const DAYS = 30
const AXIS_GREY = "var(--muted-foreground)"
const SHORT_DATE = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" })

const shortDate = (isoDate: string) => SHORT_DATE.format(new Date(`${isoDate}T00:00:00Z`))

function DayTooltip({ active, payload }: { active?: boolean; payload?: { payload?: AccuracyDay }[] }) {
  const day = payload?.[0]?.payload
  if (!active || !day) return null
  return (
    <div className="panel space-y-1 rounded-xl px-3 py-2.5 text-xs shadow-lg">
      <p className="font-medium">{shortDate(day.date)}</p>
      <p>
        Level right <span className="readout font-medium">{formatShare(day.level_accuracy)}</span>
        {day.method === "model" && (
          <span className="text-muted-foreground"> (baseline {formatShare(day.baseline_level_accuracy)})</span>
        )}
      </p>
      <p className="text-muted-foreground">
        Average error <span className="readout">{formatPoints(day.mae_ratio)}</span>, {day.n_slots.toLocaleString("en-IN")} half hours checked
      </p>
    </div>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-muted/60 p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="figure readout mt-2 text-3xl">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  )
}

function LegendLine({ dashed, color, label }: { dashed?: boolean; color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg width="22" height="6" aria-hidden>
        <line x1="1" y1="3" x2="21" y2="3" stroke={color} strokeWidth="2" strokeLinecap="round" strokeDasharray={dashed ? "5 4" : undefined} />
      </svg>
      {label}
    </span>
  )
}

export function AccuracyPanel() {
  const { data, error, isLoading, mutate } = useAccuracy(DAYS)

  let body: React.ReactNode
  if (isLoading) body = <LoadingCard className="border-none bg-transparent p-0 shadow-none" lines={4} />
  else if (error || !data) body = <ErrorCard error={error} onRetry={() => mutate()} />
  else if (data.days.length === 0)
    body = (
      <EmptyCard
        title="The first check comes after the first full day"
        message="Each day's forecasts are saved at midnight and checked against the real readings the next day. The results appear here."
      />
    )
  else {
    const { summary } = data
    const byModel = data.days.some((day) => day.method === "model")
    body = (
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Days checked" value={String(summary.days_scored)} sub={`${(summary.slots_checked ?? 0).toLocaleString("en-IN")} half hours`} />
          <Stat
            label="Level right"
            value={summary.avg_level_accuracy == null ? "-" : formatShare(summary.avg_level_accuracy)}
            sub={byModel && summary.avg_baseline_level_accuracy != null ? `Baseline: ${formatShare(summary.avg_baseline_level_accuracy)}` : undefined}
          />
          <Stat
            label="Average error"
            value={summary.avg_mae_ratio == null ? "-" : formatPoints(summary.avg_mae_ratio)}
            sub={byModel && summary.avg_baseline_mae_ratio != null ? `Baseline: ${formatPoints(summary.avg_baseline_mae_ratio)}` : undefined}
          />
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <LegendLine color="var(--accent)" label="Forecasts in use" />
            {byModel && <LegendLine dashed color="var(--muted-foreground)" label="Baseline (historical average)" />}
          </div>
          <div className="h-56 w-full sm:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.days} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tickFormatter={shortDate} stroke={AXIS_GREY} fontSize={11} tickLine={false} axisLine={false} minTickGap={20} />
                <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={formatShare} stroke={AXIS_GREY} fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip content={<DayTooltip />} cursor={{ stroke: "var(--border-strong)" }} />
                {byModel && (
                  <Line
                    dataKey="baseline_level_accuracy"
                    stroke="var(--muted-foreground)"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                    activeDot={false}
                    isAnimationActive={false}
                  />
                )}
                <Line
                  dataKey="level_accuracy"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  dot={{ r: 4, fill: "var(--accent)", stroke: "var(--card)", strokeWidth: 2 }}
                  activeDot={{ r: 5, fill: "var(--accent)", stroke: "var(--card)", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        {!byModel && (
          <p className="text-xs text-muted-foreground">
            So far the forecasts in use are the baseline itself, so there is nothing to compare yet. Once the ML model is in use, the
            baseline&apos;s score is shown next to it every day.
          </p>
        )}
      </div>
    )
  }

  return (
    <section className="panel space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="font-semibold">Were we right? (last {DAYS} days)</h2>
        <p className="text-sm text-muted-foreground">
          How often the forecast level matched what really happened, checked every day on days no model had seen.
        </p>
      </div>
      {body}
    </section>
  )
}
