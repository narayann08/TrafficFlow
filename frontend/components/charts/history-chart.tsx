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

  return (
    <div className="h-64 w-full lg:h-[340px]">
      <ResponsiveContainer width="100%" height="100%" onResize={(_, newHeight) => setHeight(newHeight)}>
        <AreaChart data={toChartPoints(points)} margin={{ top: TOP_PX, right: 4, bottom: 0, left: -8 }}>
          {signalGradient("history-signal", TOP_PX, height - AXIS_PX)}
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis height={AXIS_PX} dataKey="time" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={formatTick} minTickGap={36} {...AXIS_PROPS} />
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
