"use client"

/**
 * accuracy-panel.tsx: "Were we right?" (GET /api/model/accuracy). Every day's
 * forecasts are saved at midnight and checked against the readings the next day;
 * this shows how often the level was right, next to the simple baseline.
 */

import { CalendarCheck } from "lucide-react"
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_PROPS, ChartTooltip, TooltipRow } from "@/components/charts/chart-tooltip"
import { formatPoints, formatShare } from "@/components/model/model-card"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { useAccuracy } from "@/hooks/use-api"
import { addDays, formatLongDate } from "@/lib/dates"
import type { AccuracyDay } from "@/lib/types"

export const ACCURACY_DAYS = 30
/** One checked day is a single dot: the line needs at least two. */
const MIN_DAYS_FOR_CHART = 2
const SHORT_DATE = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" })

const shortDate = (isoDate: string) => SHORT_DATE.format(new Date(`${isoDate}T00:00:00Z`))

function DayTooltip({ active, payload }: { active?: boolean; payload?: { payload?: AccuracyDay }[] }) {
  const day = payload?.[0]?.payload
  if (!active || !day) return null
  return (
    <ChartTooltip title={shortDate(day.date)}>
      <TooltipRow label="Level right" value={formatShare(day.level_accuracy)} />
      {day.rush_level_accuracy != null && <TooltipRow label="In rush hours" value={formatShare(day.rush_level_accuracy)} />}
      {day.method === "model" && <TooltipRow label="Baseline" value={formatShare(day.baseline_level_accuracy)} />}
      <TooltipRow label="Average error" value={formatPoints(day.mae_ratio)} />
      <TooltipRow label="Half hours checked" value={day.n_slots.toLocaleString("en-IN")} />
    </ChartTooltip>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="py-3 first:pt-0 last:pb-0 sm:px-5 sm:py-0 sm:first:pl-0 sm:last:pr-0">
      <p className="text-[12px] text-muted-foreground">{label}</p>
      <p className="figure readout mt-1.5 text-[26px] sm:mt-2 sm:text-[30px]">{value}</p>
      {sub && <p className="mt-1 text-[12px] text-muted-foreground sm:mt-1.5">{sub}</p>}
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
  const { data, error, isLoading, mutate } = useAccuracy(ACCURACY_DAYS)

  let body: React.ReactNode
  if (isLoading && !error) body = <LoadingCard bare lines={4} />
  else if (!data) body = <ErrorCard error={error} onRetry={() => mutate()} />
  else if (data.days.length === 0)
    body = (
      <EmptyCard
        icon={CalendarCheck}
        title={
          data.first_check_on
            ? `The first results appear on ${formatLongDate(data.first_check_on)}`
            : "The first check comes after the first full day"
        }
        message={
          data.first_check_on
            ? `Forecasts have been saved every day since ${formatLongDate(addDays(data.first_check_on, -1))}. Each day is checked against the real readings just after midnight, once it is over.`
            : "Each day's forecasts are saved at midnight and checked against the real readings the next day. The results appear here."
        }
      />
    )
  else {
    const { summary } = data
    const byModel = data.days.some((day) => day.method === "model")
    const scores = data.days.flatMap((day) => (byModel ? [day.level_accuracy, day.baseline_level_accuracy] : [day.level_accuracy]))
    const minScore = scores.length > 0 ? Math.min(...scores) : 0
    // Zoom the Y-axis to the nearest 25% step below the data so daily accuracy shifts stay legible.
    const yFloor = Math.max(0, Math.min(0.5, Math.floor((minScore - 0.05) * 4) / 4))
    const yTicks = Array.from({ length: Math.round((1 - yFloor) / 0.25) + 1 }, (_, index) => yFloor + index * 0.25)

    // Days where the champion model version changed, for vertical chart markers.
    const modelChanges = data.days.reduce<string[]>((changes, day, index) => {
      if (index > 0 && day.model_version && day.model_version !== data.days[index - 1].model_version) {
        changes.push(day.date)
      }
      return changes
    }, [])

    body = (
      <div className="space-y-5">
        <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Stat
            label="Level right, rush hours"
            value={summary.avg_rush_level_accuracy == null ? "–" : formatShare(summary.avg_rush_level_accuracy)}
            sub={
              byModel && summary.avg_rush_baseline_level_accuracy != null
                ? `Baseline: ${formatShare(summary.avg_rush_baseline_level_accuracy)}`
                : "8–11 am and 5–9 pm"
            }
          />
          <Stat
            label="Level right, day and night"
            value={summary.avg_level_accuracy == null ? "–" : formatShare(summary.avg_level_accuracy)}
            sub={
              byModel && summary.avg_baseline_level_accuracy != null
                ? `Baseline: ${formatShare(summary.avg_baseline_level_accuracy)}`
                : "Empty nights are easy to get right"
            }
          />
          <Stat
            label="Average error"
            value={summary.avg_mae_ratio == null ? "–" : formatPoints(summary.avg_mae_ratio)}
            sub={byModel && summary.avg_baseline_mae_ratio != null ? `Baseline: ${formatPoints(summary.avg_baseline_mae_ratio)}` : "Forecast against real reading"}
          />
        </div>
        <p className="text-[12px] text-muted-foreground">
          {summary.days_scored} {summary.days_scored === 1 ? "day" : "days"} checked, {(summary.slots_checked ?? 0).toLocaleString("en-IN")} half hours in all.
          {byModel && " Rush hours are 8–11 am and 5–9 pm."}
        </p>
        {data.days.length < MIN_DAYS_FOR_CHART ? (
          <p className="text-[13px] leading-5 text-muted-foreground">
            A chart of the daily scores appears once {MIN_DAYS_FOR_CHART} days have been checked.
          </p>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-muted-foreground">
              <LegendLine color="var(--accent)" label="Forecasts in use" />
              {byModel && <LegendLine dashed color="var(--muted-foreground)" label="Baseline (historical average)" />}
            </div>
            <div
              className="h-56 w-full sm:h-64"
              role="img"
              aria-label={`Daily forecast level accuracy over the last ${summary.days_scored} checked days, averaging ${summary.avg_level_accuracy == null ? "no score" : formatShare(summary.avg_level_accuracy)}.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.days} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={20} {...AXIS_PROPS} />
                  <YAxis domain={[yFloor, 1]} ticks={yTicks} tickFormatter={formatShare} width={44} {...AXIS_PROPS} />
                  <Tooltip content={<DayTooltip />} cursor={{ stroke: "var(--border-strong)" }} isAnimationActive={false} />
                  {modelChanges.map((changeDate) => (
                    <ReferenceLine
                      key={changeDate}
                      x={changeDate}
                      stroke="var(--border-strong)"
                      strokeDasharray="3 3"
                      label={{ value: "New model", position: "insideTopRight", fill: "var(--muted-foreground)", fontSize: 10, fontFamily: "var(--font-sans)" }}
                    />
                  ))}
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
                    dot={{ r: 3, fill: "var(--accent)", stroke: "var(--card)", strokeWidth: 2 }}
                    activeDot={{ r: 5, fill: "var(--accent)", stroke: "var(--card)", strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
        {!byModel && (
          <p className="text-[12px] leading-5 text-muted-foreground">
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
        <h3 className="font-semibold">Were we right? Last {ACCURACY_DAYS} days</h3>
        <p className="mt-1 text-[13px] text-muted-foreground">
          How often the forecast level matched what really happened, checked every day on days no model had seen.
        </p>
      </div>
      {body}
    </section>
  )
}
