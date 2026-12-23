"use client"

/**
 * story-visuals.tsx: four miniature live-data visuals for the home page's
 * "What TrafficFlow does" showcase. Every number shown comes directly from the
 * live APIs (never invented sample numbers).
 */

import { ArrowRight, CheckCircle2, CloudRain, Sun } from "lucide-react"
import { DayProgress } from "@/components/ui/day-progress"
import { Lamp, LevelTag } from "@/components/ui/lamp"
import { Skeleton } from "@/components/ui/skeleton"
import { useAccuracy, useCityDay, useModel } from "@/hooks/use-api"
import { formatLongDate } from "@/lib/dates"
import { clock, clockHour, formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveResponse } from "@/lib/types"
import { describeWeather } from "@/lib/weather"

/** 1. Architectural 250 m junction measurement diagram + live coverage strip. */
export function JunctionDiagram({ live }: { live: LiveResponse }) {
  const slowest = live.hotspots[0]
  const median = live.hotspots[Math.floor(live.hotspots.length / 2)] ?? slowest
  const freest = live.hotspots[live.hotspots.length - 1] ?? slowest
  const weather = live.weather

  return (
    <div className="space-y-3 rounded-[12px] border border-border bg-card p-4 shadow-[0_10px_28px_-14px_rgb(0_0_0/0.35)]">
      <svg viewBox="0 0 280 120" className="h-[112px] w-full" aria-hidden>
        {/* Subtle outer street grid (dimmed outside the 250 m measurement radius) */}
        <g stroke="var(--border-strong)" strokeWidth="1" strokeOpacity="0.45">
          <line x1="20" y1="60" x2="260" y2="60" />
          <line x1="140" y1="8" x2="140" y2="112" />
          <line x1="68" y1="16" x2="212" y2="104" />
          <line x1="212" y1="16" x2="68" y2="104" />
        </g>

        {/* Measured main-road approaches inside the 250 m circle, coloured by real live levels */}
        <g strokeLinecap="round" strokeWidth="3.5">
          <line x1="94" y1="60" x2="140" y2="60" stroke={LEVELS[slowest.level].fill} />
          <line x1="140" y1="60" x2="186" y2="60" stroke={LEVELS[median.level].fill} />
          <line x1="140" y1="16" x2="140" y2="60" stroke={LEVELS[freest.level].fill} />
          <line x1="140" y1="60" x2="140" y2="104" stroke={LEVELS[median.level].fill} />
        </g>

        {/* 250 m dashed perimeter circle */}
        <circle
          cx="140"
          cy="60"
          r="46"
          fill="color-mix(in srgb, var(--accent) 5%, transparent)"
          stroke="var(--accent)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {/* Radius indicator + 250 m callout */}
        <line x1="140" y1="60" x2="173" y2="28" stroke="var(--muted-foreground)" strokeWidth="1" strokeDasharray="2 2" />
        <text x="192" y="26" fill="var(--muted-foreground)" fontSize="10" fontFamily="var(--font-sans)">
          250&nbsp;m radius
        </text>

        {/* Central junction marker */}
        <circle cx="140" cy="60" r="5" fill={LEVELS[slowest.level].fill} stroke="var(--card)" strokeWidth="2" />
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-[12px] text-muted-foreground">
        <span className="readout font-medium text-foreground">{live.hotspots.length} junctions</span>
        <span>Every 30&nbsp;min</span>
        {weather && (
          <span className="readout inline-flex items-center gap-1">
            {weather.rain_mm > 0 ? (
              <CloudRain className="size-3.5 text-accent" strokeWidth={1.75} aria-hidden />
            ) : (
              <Sun className="size-3.5 text-muted-foreground" strokeWidth={1.75} aria-hidden />
            )}
            {Math.round(weather.temperature_c)}° {describeWeather(weather.weather_code).toLowerCase()}
          </span>
        )}
      </div>
    </div>
  )
}

/** 2. Real 24-hour rhythm bar strip from today's/usual city readings. */
export function RhythmStrip() {
  const { data } = useCityDay()
  const source = data && data.usual.length > 0 ? data.usual : (data?.today ?? [])
  const byHour = new Map<number, { ratio: number; level: (typeof source)[number]["level"] }>()

  for (const slot of source) {
    const hour = Number(slot.local_time.slice(0, 2))
    const prev = byHour.get(hour)
    if (!prev || slot.average_ratio < prev.ratio) {
      byHour.set(hour, { ratio: slot.average_ratio, level: slot.level })
    }
  }

  const slowest = source.length > 0 ? source.reduce((worst, slot) => (slot.average_ratio < worst.average_ratio ? slot : worst)) : null
  const label = data && data.usual.length > 0 ? "Usual slowest" : "Slowest so far today"

  return (
    <div className="space-y-3 rounded-[12px] border border-border bg-card p-4 shadow-[0_10px_28px_-14px_rgb(0_0_0/0.35)]">
      <div className="flex h-[84px] items-end gap-[3px] pt-2" aria-hidden>
        {Array.from({ length: 24 }, (_, hour) => {
          const entry = byHour.get(hour)
          const height = entry ? Math.max(18, Math.round(entry.ratio * 100)) : 20
          return (
            <span
              key={hour}
              className="flex-1 rounded-t-[2px]"
              style={{
                height: `${height}%`,
                backgroundColor: entry ? LEVELS[entry.level].fill : "var(--muted)",
                opacity: entry ? (entry.level === "low" ? 0.55 : 0.9) : 0.6,
              }}
            />
          )
        })}
      </div>
      <div className="readout flex justify-between text-[11px] text-muted-foreground" aria-hidden>
        <span>{clockHour(0)}</span>
        <span>{clockHour(6)}</span>
        <span>{clockHour(12)}</span>
        <span>{clockHour(18)}</span>
        <span>{clockHour(23)}</span>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5 text-[12px] text-muted-foreground">
        {slowest ? (
          <>
            <span>
              {label}: <span className="readout font-medium text-foreground">{clock(slowest.local_time)}</span>
            </span>
            <LevelTag level={slowest.level} className="text-[12px]" />
          </>
        ) : (
          <span>Builds a 7×24 pattern for every junction</span>
        )}
      </div>
    </div>
  )
}

/** 3. Live route preview using real junctions from the current reading. */
export function RoutePreview({ live }: { live: LiveResponse }) {
  const picks = live.hotspots.slice(0, 2)
  const windows = ["Morning", "Midday", "Evening"]

  return (
    <div className="space-y-3 rounded-[12px] border border-border bg-card p-4 shadow-[0_10px_28px_-14px_rgb(0_0_0/0.35)]">
      <ol className="space-y-2">
        {picks.map((junction, index) => (
          <li key={junction.id} className="flex items-center gap-2.5 rounded-[8px] border border-border bg-card px-3 py-2 text-[13px]">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold text-soft" aria-hidden>
              {index + 1}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium text-foreground">{junction.name}</span>
            <span className="inline-flex shrink-0 items-center gap-1.5">
              <Lamp level={junction.level} />
              <span className="readout text-[12px] text-soft">{formatPercent(junction.congestion_ratio)}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-[12px]">
        <div className="flex items-center gap-1.5" aria-hidden>
          {windows.map((name, index) => (
            <span
              key={name}
              className={
                index === 0
                  ? "rounded-[6px] border border-accent bg-[color-mix(in_srgb,var(--accent)_10%,var(--card))] px-2 py-0.5 font-medium text-accent"
                  : "rounded-[6px] border border-border bg-card px-2 py-0.5 text-muted-foreground"
              }
            >
              {name}
            </span>
          ))}
        </div>
        <span className="text-muted-foreground">Up to 7 days ahead</span>
      </div>
    </div>
  )
}

/** 4. Real verification pipeline status from /api/model and /api/model/accuracy. */
export function VerificationCard() {
  const model = useModel()
  const accuracy = useAccuracy(30)
  const daysScored = accuracy.data?.summary.days_scored ?? 0
  const levelRight = accuracy.data?.summary.avg_level_accuracy
  const rushRight = accuracy.data?.summary.avg_rush_level_accuracy
  const daysCollected = model.data?.days_collected ?? 0
  const minDays = model.data?.min_training_days ?? 14
  const steps = ["Forecast", "Real reading", "Graded"]

  return (
    <div className="space-y-3 rounded-[12px] border border-border bg-card p-4 shadow-[0_10px_28px_-14px_rgb(0_0_0/0.35)]">
      <ol className="flex items-center justify-between gap-1 text-[12px]" aria-hidden>
        {steps.map((step, index) => (
          <li key={step} className="flex min-w-0 items-center gap-1.5">
            {index > 0 && <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />}
            <span className="truncate rounded-[6px] border border-border bg-card px-2 py-1 font-medium text-foreground">{step}</span>
          </li>
        ))}
      </ol>

      <div className="rounded-[8px] border border-border bg-card p-3">
        {model.isLoading || accuracy.isLoading ? (
          <div className="space-y-2.5" aria-busy="true" aria-label="Loading verification status">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-2 w-full" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        ) : !model.data && !accuracy.data ? (
          <p className="text-[12px] text-muted-foreground">Verification status is temporarily unavailable.</p>
        ) : daysScored > 0 && levelRight != null ? (
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <p className="text-[11px] text-muted-foreground">Last {daysScored} {daysScored === 1 ? "day" : "days"} checked</p>
              <p className="figure readout mt-1 text-[24px]">{Math.round((rushRight ?? levelRight) * 100)}% right</p>
              {rushRight != null && (
                <p className="mt-1.5 text-[11px] text-muted-foreground">in rush hours, {Math.round(levelRight * 100)}% over the whole day</p>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--level-low)]">
              <CheckCircle2 className="size-3.5" strokeWidth={1.75} aria-hidden />
              {model.data?.method === "model" && model.data.champion ? model.data.champion.label : "Baseline"}
            </span>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2 text-[12px]">
              <span className="font-medium text-foreground">
                {daysCollected >= minDays ? "Ready for first model check" : "Collecting baseline days"}
              </span>
              {model.data && <DayProgress.Count days={daysCollected} needed={minDays} />}
            </div>
            <DayProgress days={daysCollected} needed={minDays} />
            <p className="text-[12px] text-muted-foreground">
              {accuracy.data?.first_check_on
                ? `First graded day appears on ${formatLongDate(accuracy.data.first_check_on)}.`
                : "Forecasts are frozen at midnight and checked the next morning."}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
