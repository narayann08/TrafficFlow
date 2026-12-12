"use client"

/**
 * history-chart.tsx: line chart of the congestion ratio over time (0-100 % of
 * free-flow speed) on top of coloured bands for the four levels.
 * Missing collection slots are drawn as gaps, never filled in.
 */

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { LevelBadge } from "@/components/traffic/level-badge"
import { formatIstDay, formatIstTime, formatPercent, formatSpeed } from "@/lib/format"
import { LEVEL_ORDER, LEVELS, levelMaxRatio } from "@/lib/levels"
import type { HistoryPoint } from "@/lib/types"

const SLOT_MS = 30 * 60_000 // collection interval (COLLECT_INTERVAL_MIN = 30)
const GAP_AFTER_MS = SLOT_MS * 1.5 // a longer jump between points means slots are missing
const BAND_OPACITY = 0.1
const Y_TICKS = [0, 0.4, 0.6, 0.8, 1]
const INK = "#15204a"
const SLATE = "#5a6380"
const HAIRLINE = "#d8dde6"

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
    <div className="space-y-1.5 rounded-lg border border-border bg-popover px-3 py-2.5 text-[13px] shadow-md">
      <p className="font-semibold">
        {formatIstDay(point.slot_time)}, {point.local_time} IST
      </p>
      <p className="flex items-center gap-2">
        <LevelBadge level={point.level} /> {formatPercent(point.congestion_ratio)}
      </p>
      <p>
        {formatSpeed(point.current_speed_kmph)} of {formatSpeed(point.free_flow_speed_kmph)} free flow
      </p>
    </div>
  )
}

export function HistoryChart({ points, hours }: { points: HistoryPoint[]; hours: number }) {
  const formatTick = (time: number) => {
    const iso = new Date(time).toISOString()
    return hours <= 24 ? formatIstTime(iso) : formatIstDay(iso)
  }

  return (
    <div className="h-64 w-full lg:h-[460px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={toChartPoints(points)} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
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
          <CartesianGrid stroke={HAIRLINE} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            tickFormatter={formatTick}
            stroke={SLATE}
            fontSize={11}
            minTickGap={24}
          />
          <YAxis domain={[0, 1]} ticks={Y_TICKS} tickFormatter={formatPercent} stroke={SLATE} fontSize={11} />
          <Tooltip content={<PointTooltip />} />
          <Line
            type="monotone"
            dataKey="ratio"
            stroke={INK}
            strokeWidth={2.5}
            dot={points.length < 3}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
