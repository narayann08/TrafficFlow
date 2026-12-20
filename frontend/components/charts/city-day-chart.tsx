"use client"

/**
 * city-day-chart.tsx: today across the whole city, from midnight to now, against a
 * usual day of the same weekday (GET /api/traffic/city/day). Today is the
 * signal-coloured line; the usual is a quiet dashed line under it.
 */

import { CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_PROPS, ChartTooltip, TooltipRow } from "@/components/charts/chart-tooltip"
import { signalGradient } from "@/components/charts/signal-line"
import { LevelTag } from "@/components/ui/lamp"
import { FIRM_USUAL_DAYS } from "@/lib/city-day"
import { clock, formatPercent } from "@/lib/format"
import type { CityDayResponse, Level } from "@/lib/types"

const HEIGHT_PX = 176
const EDGE_PX = 8
const FLOOR = 0.4 // the axis starts at 40% unless the city was slower than that
const Y_TICKS = [0, 0.4, 0.6, 0.8, 1]
const X_TICKS = [0, 360, 720, 1080, 1440] // midnight, 6 am, noon, 6 pm, midnight
const SLOTS = 48
const X_AXIS_PX = 22

interface Row {
  minute: number // minutes after midnight (IST)
  time: string // "HH:MM"
  today: number | null
  level?: Level
  usual: number | null
}

function toHhmm(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`
}

/** One row per half hour of the day; today's missing slots stay null, so the line shows a gap. */
function toRows(day: CityDayResponse): Row[] {
  const today = new Map(day.today.map((slot) => [slot.local_time, slot]))
  const usual = new Map(day.usual.map((slot) => [slot.local_time, slot]))
  return Array.from({ length: SLOTS }, (_, index) => {
    const time = toHhmm(index * 30)
    return {
      minute: index * 30,
      time,
      today: today.get(time)?.average_ratio ?? null,
      level: today.get(time)?.level,
      usual: usual.get(time)?.average_ratio ?? null,
    }
  })
}

function RowTooltip({ active, payload, usualLabel }: { active?: boolean; payload?: { payload?: Row }[]; usualLabel: string }) {
  const row = payload?.[0]?.payload
  if (!active || !row || (row.today == null && row.usual == null)) return null
  return (
    <ChartTooltip title={clock(row.time)}>
      {row.today != null && row.level && <TooltipRow label={<LevelTag level={row.level} className="text-[12px]" />} value={formatPercent(row.today)} />}
      {row.usual != null && <TooltipRow label={usualLabel} value={formatPercent(row.usual)} />}
    </ChartTooltip>
  )
}

export function CityDayChart({ day, weekday, nowMinute }: { day: CityDayResponse; weekday: string; nowMinute: number | null }) {
  const rows = toRows(day)
  const values = rows.flatMap((row) => [row.today, row.usual]).filter((value): value is number => value != null)
  const floor = Math.min(...values) < FLOOR ? 0 : FLOOR
  const usualLabel = day.usual_days < FIRM_USUAL_DAYS ? `${weekday} before` : `Usual ${weekday}`
  const last = day.today[day.today.length - 1]

  return (
    <div
      role="img"
      aria-label={
        last
          ? `City average today: ${formatPercent(last.average_ratio)} of free-flow speed at ${clock(last.local_time)}.`
          : "No city readings yet today."
      }
    >
      <ResponsiveContainer width="100%" height={HEIGHT_PX}>
        <ComposedChart data={rows} margin={{ top: EDGE_PX, right: 4, bottom: 0, left: 0 }}>
          {signalGradient("city-day-signal", EDGE_PX, HEIGHT_PX - X_AXIS_PX, floor)}
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="minute"
            type="number"
            domain={[0, 1440]}
            ticks={X_TICKS}
            tickFormatter={(minute: number) => (minute === 1440 ? "" : clock(toHhmm(minute)))}
            interval={0}
            height={X_AXIS_PX}
            {...AXIS_PROPS}
          />
          <YAxis domain={[floor, 1]} ticks={Y_TICKS.filter((tick) => tick >= floor)} tickFormatter={formatPercent} interval={0} width={38} {...AXIS_PROPS} />
          <Tooltip content={<RowTooltip usualLabel={usualLabel} />} cursor={{ stroke: "var(--border-strong)" }} isAnimationActive={false} />
          {nowMinute != null && <ReferenceLine x={nowMinute} stroke="var(--border-strong)" strokeDasharray="2 3" />}
          <Line
            type="monotone"
            dataKey="usual"
            stroke="var(--muted-foreground)"
            strokeOpacity={day.usual_days < FIRM_USUAL_DAYS ? 0.45 : 1}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            dot={false}
            activeDot={false}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="today"
            stroke="url(#city-day-signal)"
            strokeWidth={2.5}
            strokeLinecap="round"
            dot={false}
            activeDot={{ r: 4, fill: "var(--foreground)", stroke: "var(--card)", strokeWidth: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
