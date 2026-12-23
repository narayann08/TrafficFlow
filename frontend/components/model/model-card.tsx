"use client"

/**
 * model-card.tsx: the "How it works" page's model section (GET /api/model).
 * Before the first training: progress towards it. After: the champion, how all
 * four models compared on days they never saw, what the model relies on most,
 * and how often each real level was predicted right.
 */

import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { LevelBadge } from "@/components/traffic/level-badge"
import { DayProgress } from "@/components/ui/day-progress"
import { useModel } from "@/hooks/use-api"
import { formatIstDay } from "@/lib/format"
import { LEVEL_ORDER, LEVELS } from "@/lib/levels"
import type { FeatureImportance, ModelResponse, ModelScore } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Plain names for the model's inputs (backend/app/ml/features.py). */
const FEATURE_NAMES: Record<string, string> = {
  hotspot_id: "Which junction",
  special_day_type: "Festival or special day",
  hour: "Hour of the day",
  minute_of_day: "Time of day",
  time_sin: "Time of day (cycle)",
  time_cos: "Time of day (cycle)",
  day_of_week: "Day of the week",
  day_sin: "Day of the week (cycle)",
  day_cos: "Day of the week (cycle)",
  is_weekend: "Weekend",
  is_holiday: "Public holiday",
  rain_mm: "Rain",
  temperature_c: "Temperature",
  is_raining: "Raining or not",
}

const MAX_FEATURES = 8
const MIN_SHARE_OF_LARGEST = 0.01 // an input below this would be an empty bar
const SHORT_DATE = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" })

function formatIsoDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? isoDate : SHORT_DATE.format(date)
}

/** 0.074 -> "7.4 pts": the error in percentage points of free-flow speed. */
export function formatPoints(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}\u00a0pts`
}

/** 0.074 and 0.006 -> "7.4 ± 0.6 pts" (no spread with a single test window). */
function formatError(score: ModelScore): string {
  if (!score.mae_ratio_std) return formatPoints(score.mae_ratio)
  return `${(score.mae_ratio * 100).toFixed(1)}\u00a0±\u00a0${(score.mae_ratio_std * 100).toFixed(1)}\u00a0pts`
}

export function formatShare(share: number): string {
  return `${Math.round(share * 100)}%`
}

function Progress({ data }: { data: ModelResponse }) {
  const { days_collected: days, min_training_days: needed } = data
  return (
    <section className="panel space-y-5 p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">The ML model</h3>
        <DayProgress.Count days={days} needed={needed} />
      </div>
      <DayProgress days={days} needed={needed} />
      <p className="max-w-3xl text-sm leading-6 text-soft">
        {days >= needed
          ? "Enough data collected. The models train automatically within a day; this page then shows how they compare."
          : `The ML models train automatically once ${needed} full days of readings exist (${days} so far). Until then, forecasts are historical averages: the same half hour on similar days over the past 4 weeks.`}
      </p>
    </section>
  )
}

function formatVsBaseline(pct: number): string {
  const rounded = Math.round(Math.abs(pct))
  if (rounded === 0) return "0%"
  return `${pct > 0 ? "-" : "+"}${rounded}%`
}

function ComparisonTable({ data }: { data: ModelResponse }) {
  const championName = data.champion?.name
  const windows = data.champion?.training_data.test_windows ?? 1
  return (
    // on phones the table scrolls sideways: with a tab stop, so the arrow keys can do it too
    <div className="-mx-2 overflow-x-auto px-2" role="region" aria-label="The four models compared" tabIndex={0}>
      <table className="w-full min-w-[600px] text-left text-sm">
        <thead className="text-[12px] text-muted-foreground">
          <tr className="border-b border-border">
            <th className="px-3 py-2 font-normal">Model</th>
            <th className="px-3 py-2 text-right font-normal">Average error</th>
            <th className="px-3 py-2 text-right font-normal">Level right</th>
            <th className="px-3 py-2 text-right font-normal">Macro-F1</th>
            <th className="px-3 py-2 text-right font-normal">Error vs baseline</th>
            {windows > 1 && <th className="px-3 py-2 text-right font-normal">Better than baseline</th>}
          </tr>
        </thead>
        <tbody className="readout">
          {data.comparison.map((score) => {
            const isChampion = score.name === championName
            return (
              <tr key={score.name} className={cn("border-b border-border last:border-0", isChampion && "bg-muted/70")}>
                <td className={cn("px-3 py-2.5 font-sans", isChampion && "rounded-l-[8px] font-medium")}>
                  {score.label}
                  {isChampion && (
                    <span className="ml-2 rounded-[4px] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] px-1.5 py-0.5 font-sans text-[11px] font-medium text-accent">
                      In use
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right">{formatError(score)}</td>
                <td className="px-3 py-2.5 text-right">{formatShare(score.level_accuracy)}</td>
                <td className="px-3 py-2.5 text-right">{score.macro_f1.toFixed(2)}</td>
                <td className={cn("px-3 py-2.5 text-right", windows <= 1 && isChampion && "rounded-r-[8px]")}>
                  {score.name === "baseline" ? "–" : formatVsBaseline(score.vs_baseline_pct)}
                </td>
                {windows > 1 && (
                  <td className={cn("px-3 py-2.5 text-right", isChampion && "rounded-r-[8px]")}>
                    {score.windows_beaten == null ? "–" : `${score.windows_beaten} of ${windows}`}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Inputs merged by plain name (the two time-of-day cycle inputs become one bar), without those that hardly matter. */
function topInputs(items: FeatureImportance[]): { name: string; importance: number }[] {
  const merged = new Map<string, number>()
  for (const item of items) {
    const name = FEATURE_NAMES[item.feature] ?? item.feature
    merged.set(name, (merged.get(name) ?? 0) + Math.max(0, item.importance))
  }
  const largest = Math.max(...merged.values(), 0)
  return [...merged.entries()]
    .map(([name, importance]) => ({ name, importance }))
    .filter((input) => input.importance > largest * MIN_SHARE_OF_LARGEST)
    .sort((a, b) => b.importance - a.importance)
    .slice(0, MAX_FEATURES)
}

function Importance({ items }: { items: FeatureImportance[] }) {
  const inputs = topInputs(items)
  const largest = inputs[0]?.importance ?? 0
  if (largest <= 0) return null
  return (
    <ul className="space-y-2.5">
      {inputs.map((input) => {
        const relative = Math.round((100 * input.importance) / largest)
        return (
          <li key={input.name} className="grid grid-cols-[minmax(0,170px)_1fr] items-center gap-3 text-[13px]">
            <span className="truncate text-soft">
              {input.name}
              <span className="sr-only"> ({relative}% of top input)</span>
            </span>
            <span className="h-1.5 rounded-full bg-muted" aria-hidden>
              <span className="animate-bar-grow block h-full rounded-full bg-accent" style={{ width: `${(100 * input.importance) / largest}%` }} />
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function ConfusionTable({ matrix }: { matrix: number[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-[12px] text-muted-foreground">
          <tr>
            <th className="py-2 pr-3 text-left font-normal">Real level</th>
            <th className="px-2 py-2 text-right font-normal">Predicted right</th>
            <th className="py-2 pl-2 text-right font-normal">Slots</th>
          </tr>
        </thead>
        <tbody className="readout">
          {LEVEL_ORDER.map((level, row) => {
            const total = matrix[row]?.reduce((sum, count) => sum + count, 0) ?? 0
            const right = matrix[row]?.[row] ?? 0
            const share = total ? right / total : null
            return (
              <tr key={level} className="border-t border-border">
                <td className="py-2.5 pr-3">
                  <LevelBadge level={level} />
                </td>
                <td className="px-2 py-2.5">
                  <div className="flex items-center justify-end gap-3">
                    {share !== null && (
                      <span className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-muted sm:block" aria-hidden>
                        <span
                          className="animate-bar-grow block h-full rounded-full"
                          style={{ width: `${Math.round(share * 100)}%`, backgroundColor: LEVELS[level].fill }}
                        />
                      </span>
                    )}
                    <span className="w-10 text-right">{share !== null ? formatShare(share) : "–"}</span>
                  </div>
                </td>
                <td className="py-2.5 pl-2 text-right text-muted-foreground">{total.toLocaleString("en-IN")}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function ModelCard() {
  const { data, error, isLoading, mutate } = useModel()
  if (isLoading && !error) return <LoadingCard lines={6} />
  if (!data) return <ErrorCard error={error} onRetry={() => mutate()} />
  if (data.status === "collecting_data" || !data.champion) return <Progress data={data} />

  const { champion } = data
  const training = champion.training_data
  // when the plain average wins, the API learns it again every day (predictor.py), so "trained on" would be wrong
  const isAverage = champion.name === "baseline"
  return (
    <div className="space-y-5">
      <section className="panel space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold">In use: {champion.label}</h3>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {isAverage ? "Models compared" : "Trained"} {formatIstDay(champion.created_at)}
          </p>
        </div>
        {isAverage && (
          <p className="max-w-3xl text-sm leading-6 text-soft">
            No machine learning model beat the plain average by enough, so forecasts are that average: the same half hour on similar days
            over the past 4 weeks, worked out again every day. The models try again about once a week, with more days to learn from.
          </p>
        )}
        <p className="mt-1 text-[13px] text-muted-foreground">
          {isAverage ? "Compared" : "Trained"} on the readings of {formatIsoDate(training.from)} to {formatIsoDate(training.to)}, {training.days} of them full days:{" "}
          {training.rows.toLocaleString("en-IN")} half hours at {training.hotspots} junctions.{" "}
          {training.test_windows > 1
            ? `All four models were tested on the newest ${training.test_days} days, in ${training.test_windows} windows one after another; for each window they learned only from the days before it. To be used, a model must beat the baseline by at least 5% on average and in most windows.`
            : `All four models learned from the first ${training.train_days} days and were tested on the newest ${training.test_days}, which none of them had seen. To be used, a model must beat the baseline by at least 5%.`}
        </p>
        <ComparisonTable data={data} />
        <p className="text-[12px] text-muted-foreground sm:hidden">Swipe the table sideways for the other columns.</p>
        <p className="text-[12px] leading-5 text-muted-foreground">
          Average error is in percentage points of free-flow speed (lower is better); the ± is how much it moved between windows. Level right is how often the predicted level
          (free flow, moderate, slow, jammed) was the real one. Macro-F1 weighs all four levels equally, so rare jams count as much as free roads.
        </p>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        {data.feature_importance.length > 0 && (
          <section className="panel space-y-4 p-5 sm:p-6">
            <div>
              <h3 className="font-semibold">What the forecast relies on most</h3>
              <p className="mt-1 text-[13px] text-muted-foreground">How much worse it gets when each input is scrambled.</p>
            </div>
            <Importance items={data.feature_importance} />
          </section>
        )}
        {data.confusion_matrix.length === LEVEL_ORDER.length && (
          <section className="panel space-y-4 p-5 sm:p-6">
            <div>
              <h3 className="font-semibold">Right level, by level</h3>
              <p className="mt-1 text-[13px] text-muted-foreground">On all test days together. Jams are rarer, so they are harder to learn.</p>
            </div>
            <ConfusionTable matrix={data.confusion_matrix} />
          </section>
        )}
      </div>
    </div>
  )
}
