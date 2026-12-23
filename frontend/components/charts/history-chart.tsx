"use client"

/**
 * history-chart.tsx: the congestion ratio over time (% of free-flow speed; the axis
 * starts just under the lowest reading) as straight segments between readings, in the
 * colour of the level they are in, over a faint area; grid lines mark where levels
 * start. Missing collection slots are drawn as gaps, never filled in.
 */

import { useState } from "react"
import { Area, AreaChart, CartesianGrid, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_PROPS, ChartTooltip, TooltipRow } from "@/components/charts/chart-tooltip"
import { aloneDot, axisFloor, axisTicks, LevelYTick, signalGradient, toChartPoints, type ChartPoint } from "@/components/charts/signal-line"
import { LevelTag } from "@/components/ui/lamp"
import { formatIstDay, formatIstTime, formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { HistoryPoint } from "@/lib/types"

const TOP_PX = 8
const AXIS_PX = 28 // height of the time axis under the plot
const START_HEIGHT_PX = 340
const HOUR_MS = 3_600_000
const IST_OFFSET_MS = 5.5 * HOUR_MS

/**
 * Axis ticks on round Indian times between two moments: every 3 hours (12 am, 3 am, …)
 * for a day, every midnight for a week. Left to itself, Recharts ticks at 7 pm, 9:30 pm…
 */
function roundTicks(first: number, last: number, stepMs: number): number[] {
  const ticks: number[] = []
  // round up in Indian time, then back to UTC
  for (let tick = Math.ceil((first + IST_OFFSET_MS) / stepMs) * stepMs - IST_OFFSET_MS; tick <= last; tick += stepMs) ticks.push(tick)
  return ticks
}

function PointTooltip({ active, payload }: { active?: boolean; payload?: { payload?: ChartPoint }[] }) {
  const point = payload?.[0]?.payload?.point
  if (!active || !point) return null
  return (
    <ChartTooltip title={`${formatIstDay(point.fetched_at)}, ${formatIstTime(point.fetched_at)}`}>
      <TooltipRow label={<LevelTag level={point.level} className="text-[12px]" />} value={formatPercent(point.congestion_ratio)} />
    </ChartTooltip>
  )
}

export function HistoryChart({ points, hours }: { points: HistoryPoint[]; hours: number }) {
  const [height, setHeight] = useState(START_HEIGHT_PX) // the gradient needs the plot height in pixels
  if (points.length === 0) return null
  const formatTick = (time: number) => {
    const iso = new Date(time).toISOString()
    return hours <= 24 ? formatIstTime(iso) : formatIstDay(iso)
  }

  const chartPoints = toChartPoints(points)
  const times = chartPoints.map((point) => point.time)
  const floor = axisFloor(points.map((point) => point.congestion_ratio))
  const ticks = times.length > 1 ? roundTicks(Math.min(...times), Math.max(...times), hours <= 24 ? 3 * HOUR_MS : 24 * HOUR_MS) : undefined
  const latest = points[points.length - 1]
  const slowest = points.length > 2 ? points.reduce((worst, point) => (point.congestion_ratio < worst.congestion_ratio ? point : worst)) : null

  return (
    <div
      className="h-64 w-full lg:h-[340px]"
      role="img"
      aria-label={`Recent readings over the last ${hours <= 24 ? "24 hours" : "7 days"}. Latest reading: ${formatPercent(latest.congestion_ratio)} at ${formatIstTime(latest.fetched_at)}.`}
    >
      <ResponsiveContainer width="100%" height="100%" onResize={(_, newHeight) => setHeight(newHeight)}>
        <AreaChart data={chartPoints} margin={{ top: TOP_PX, right: 6, bottom: 0, left: -4 }}>
          {signalGradient("history-signal", TOP_PX, height - AXIS_PX, floor)}
          <CartesianGrid stroke="var(--border)" vertical={false} />
          {hours > 24 &&
            ticks?.map((midnight) => <ReferenceLine key={midnight} x={midnight} stroke="var(--border)" strokeDasharray="3 3" />)}
          <XAxis height={AXIS_PX} dataKey="time" type="number" scale="time" domain={["dataMin", "dataMax"]} ticks={ticks} tickFormatter={formatTick} minTickGap={36} {...AXIS_PROPS} />
          <YAxis domain={[floor, 1]} ticks={axisTicks(floor)} tick={<LevelYTick />} interval={0} allowDataOverflow width={48} {...AXIS_PROPS} />
          <Tooltip content={<PointTooltip />} cursor={{ stroke: "var(--border-strong)" }} isAnimationActive={false} />
          <Area
            type="linear"
            dataKey="ratio"
            stroke="url(#history-signal)"
            strokeWidth={2}
            strokeLinecap="round"
            fill="var(--foreground)"
            fillOpacity={0.04}
            dot={aloneDot}
            activeDot={{ r: 4, fill: "var(--foreground)", stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
          {slowest && (
            <ReferenceDot
              x={Date.parse(slowest.fetched_at)}
              y={slowest.congestion_ratio}
              r={4}
              fill={LEVELS[slowest.level].fill}
              stroke="var(--card)"
              strokeWidth={2}
              ifOverflow="extendDomain"
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
