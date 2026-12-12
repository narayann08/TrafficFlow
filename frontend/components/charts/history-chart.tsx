"use client"

/**
 * history-chart.tsx: area chart of the congestion ratio over time
 * (0-100 % of free-flow speed) on top of faint bands for the four levels.
 * Missing collection slots are drawn as gaps, never filled in.
 */

import { Area, AreaChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { LevelBadge } from "@/components/traffic/level-badge"
import { formatIstDay, formatIstTime, formatPercent, formatSpeed } from "@/lib/format"
import { LEVEL_ORDER, LEVELS, levelMaxRatio } from "@/lib/levels"
import type { HistoryPoint } from "@/lib/types"

const SLOT_MS = 30 * 60_000 // collection interval (COLLECT_INTERVAL_MIN = 30)
const GAP_AFTER_MS = SLOT_MS * 1.5 // a longer jump between points means slots are missing
const BAND_OPACITY = 0.08
const Y_TICKS = [0, 0.4, 0.6, 0.8, 1]
const LINE_VIOLET = "var(--accent)"
const AXIS_GREY = "var(--muted-foreground)"
const GRID_LINE = "var(--border)"

interface ChartPoint {
  time: number // ms since epoch (UTC)
  ratio: number | null // null = deliberate gap in the line
  point?: HistoryPoint
}

/** Turn API points into chart points, adding a null wherever slots are missing. */
function toChartPoints(points: HistoryPoint[]): ChartPoint[] {
  const chartPoints: ChartPoint[] = []
  points.forEach((point, index) => {
    const time = Date.parse(point.slot_time)
    const previous = points[index - 1]
    if (previous && time - Date.parse(previous.slot_time) > GAP_AFTER_MS) {
      chartPoints.push({ time: time - 1, ratio: null })
    }
    chartPoints.push({ time, ratio: point.congestion_ratio, point })
  })
  return chartPoints
}

function PointTooltip({ active, payload }: { active?: boolean; payload?: { payload?: ChartPoint }[] }) {
  const point = payload?.[0]?.payload?.point
  if (!active || !point) return null
  return (
    <div className="panel space-y-1.5 rounded-xl px-3 py-2.5 text-xs shadow-lg">
      <p className="font-medium">
        {formatIstDay(point.slot_time)}, <span className="readout">{point.local_time}</span> IST
      </p>
      <p className="flex items-center gap-2">
        <LevelBadge level={point.level} /> <span className="readout">{formatPercent(point.congestion_ratio)}</span>
      </p>
      <p className="readout text-muted-foreground">
        {formatSpeed(point.current_speed_kmph)} of {formatSpeed(point.free_flow_speed_kmph)}
      </p>
    </div>
  )
}

export function HistoryChart({ points, hours }: { points: HistoryPoint[]; hours: number }) {
  const formatTick = (time: number) => {
    const iso = new Date(time).toISOString()
    return hours <= 24 ? formatIstTime(iso) : formatIstDay(iso)
  }
  const axisProps = { stroke: AXIS_GREY, fontSize: 11, tickLine: false, axisLine: false }

  return (
    <div className="h-64 w-full lg:h-[420px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={toChartPoints(points)} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id="flow-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={LINE_VIOLET} stopOpacity={0.22} />
              <stop offset="100%" stopColor={LINE_VIOLET} stopOpacity={0} />
            </linearGradient>
          </defs>
          {LEVEL_ORDER.map((level) => (
            <ReferenceArea
              key={level}
              y1={LEVELS[level].minRatio}
              y2={levelMaxRatio(level)}
              fill={LEVELS[level].color}
              fillOpacity={BAND_OPACITY}
              stroke="none"
              ifOverflow="hidden"
            />
          ))}
          <CartesianGrid stroke={GRID_LINE} vertical={false} />
          <XAxis dataKey="time" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={formatTick} minTickGap={28} {...axisProps} />
          <YAxis domain={[0, 1]} ticks={Y_TICKS} tickFormatter={formatPercent} {...axisProps} />
          <Tooltip content={<PointTooltip />} cursor={{ stroke: "var(--border-strong)" }} />
          <Area
            type="monotone"
            dataKey="ratio"
            stroke={LINE_VIOLET}
            strokeWidth={2}
            fill="url(#flow-fill)"
            dot={points.length < 3 ? { r: 4, fill: LINE_VIOLET, stroke: "none" } : false}
            activeDot={{ r: 5, fill: LINE_VIOLET, stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
