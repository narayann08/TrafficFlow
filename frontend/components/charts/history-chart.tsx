"use client"

/**
 * history-chart.tsx: the congestion ratio over time (0-100 % of free-flow speed)
 * as a line in the colour of the level it is in; grid lines mark where levels start.
 * Missing collection slots are drawn as gaps, never filled in.
 */

import { useState } from "react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { aloneDot, signalGradient, toChartPoints, type ChartPoint } from "@/components/charts/signal-line"
import { LevelBadge } from "@/components/traffic/level-badge"
import { formatIstDay, formatIstTime, formatPercent, formatSpeed } from "@/lib/format"
import type { HistoryPoint } from "@/lib/types"

const Y_TICKS = [0, 0.4, 0.6, 0.8, 1]
const TOP_PX = 8
const AXIS_PX = 30 // height of the time axis under the plot
const START_HEIGHT_PX = 420
const AXIS_GREY = "var(--muted-foreground)"
const GRID_LINE = "var(--border)"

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
  const [height, setHeight] = useState(START_HEIGHT_PX) // the gradient needs the plot height in pixels
  const formatTick = (time: number) => {
    const iso = new Date(time).toISOString()
    return hours <= 24 ? formatIstTime(iso) : formatIstDay(iso)
  }
  const axisProps = { stroke: AXIS_GREY, fontSize: 11, tickLine: false, axisLine: false }

  return (
    <div className="h-64 w-full lg:h-[420px]">
      <ResponsiveContainer width="100%" height="100%" onResize={(_, newHeight) => setHeight(newHeight)}>
        <LineChart data={toChartPoints(points)} margin={{ top: TOP_PX, right: 8, bottom: 0, left: -12 }}>
          {signalGradient("history-signal", TOP_PX, height - AXIS_PX)}
          <CartesianGrid stroke={GRID_LINE} vertical={false} />
          <XAxis height={AXIS_PX} dataKey="time" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={formatTick} minTickGap={28} {...axisProps} />
          <YAxis domain={[0, 1]} ticks={Y_TICKS} tickFormatter={formatPercent} {...axisProps} />
          <Tooltip content={<PointTooltip />} cursor={{ stroke: "var(--border-strong)" }} />
          <Line
            type="monotone"
            dataKey="ratio"
            stroke="url(#history-signal)"
            strokeWidth={2.5}
            strokeLinecap="round"
            dot={aloneDot}
            activeDot={{ r: 5, fill: "var(--foreground)", stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
