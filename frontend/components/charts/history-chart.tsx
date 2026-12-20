"use client"

/**
 * history-chart.tsx: the congestion ratio over time (0-100 % of free-flow speed)
 * as a line in the colour of the level it is in, over a faint area; grid lines
 * mark where levels start. Missing collection slots are drawn as gaps, never filled in.
 */

import { useState } from "react"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_PROPS, ChartTooltip, TooltipRow } from "@/components/charts/chart-tooltip"
import { aloneDot, signalGradient, toChartPoints, type ChartPoint } from "@/components/charts/signal-line"
import { LevelTag } from "@/components/ui/lamp"
import { clock, formatIstDay, formatIstTime, formatPercent } from "@/lib/format"
import type { HistoryPoint } from "@/lib/types"

const Y_TICKS = [0, 0.4, 0.6, 0.8, 1]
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
    <ChartTooltip title={`${formatIstDay(point.slot_time)}, ${clock(point.local_time)}`}>
      <TooltipRow label={<LevelTag level={point.level} className="text-[12px]" />} value={formatPercent(point.congestion_ratio)} />
    </ChartTooltip>
  )
}

export function HistoryChart({ points, hours }: { points: HistoryPoint[]; hours: number }) {
  const [height, setHeight] = useState(START_HEIGHT_PX) // the gradient needs the plot height in pixels
  const formatTick = (time: number) => {
    const iso = new Date(time).toISOString()
    return hours <= 24 ? formatIstTime(iso) : formatIstDay(iso)
  }

  const chartPoints = toChartPoints(points)
  const times = chartPoints.map((point) => point.time)
  const ticks = times.length > 1 ? roundTicks(Math.min(...times), Math.max(...times), hours <= 24 ? 3 * HOUR_MS : 24 * HOUR_MS) : undefined

  return (
    <div className="h-64 w-full lg:h-[340px]">
      <ResponsiveContainer width="100%" height="100%" onResize={(_, newHeight) => setHeight(newHeight)}>
        <AreaChart data={chartPoints} margin={{ top: TOP_PX, right: 4, bottom: 0, left: -8 }}>
          {signalGradient("history-signal", TOP_PX, height - AXIS_PX)}
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis height={AXIS_PX} dataKey="time" type="number" scale="time" domain={["dataMin", "dataMax"]} ticks={ticks} tickFormatter={formatTick} minTickGap={36} {...AXIS_PROPS} />
          <YAxis domain={[0, 1]} ticks={Y_TICKS} tickFormatter={formatPercent} width={44} {...AXIS_PROPS} />
          <Tooltip content={<PointTooltip />} cursor={{ stroke: "var(--border-strong)" }} isAnimationActive={false} />
          <Area
            type="monotone"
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
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
