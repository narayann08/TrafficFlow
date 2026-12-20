"use client"

/**
 * trend-chart.tsx: one junction's last 24 hours as a signal-coloured line over a
 * faint area, used on the Live page. Missing slots stay as gaps, like in history-chart.tsx.
 */

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_PROPS, ChartTooltip, TooltipRow } from "@/components/charts/chart-tooltip"
import { aloneDot, signalGradient, toChartPoints, type ChartPoint } from "@/components/charts/signal-line"
import { LevelTag } from "@/components/ui/lamp"
import { formatIstTime, formatPercent } from "@/lib/format"
import type { HistoryPoint } from "@/lib/types"

const HEIGHT_PX = 168
const EDGE_PX = 6 // room above and below so the line is never cut off
const USUAL_FLOOR = 0.4 // the axis starts at 40% unless the junction was jammed
const TICKS = [0, 0.4, 0.6, 0.8, 1]

function PointTooltip({ active, payload }: { active?: boolean; payload?: { payload?: ChartPoint }[] }) {
  const point = payload?.[0]?.payload?.point
  if (!active || !point) return null
  return (
    <ChartTooltip title={`${point.local_time} IST`}>
      <TooltipRow label={<LevelTag level={point.level} className="text-[12px]" />} value={formatPercent(point.congestion_ratio)} />
    </ChartTooltip>
  )
}

export function TrendChart({ points }: { points: HistoryPoint[] }) {
  const first = points[0]
  const last = points[points.length - 1]
  const lowest = Math.min(...points.map((point) => point.congestion_ratio))
  const floor = lowest < USUAL_FLOOR ? 0 : USUAL_FLOOR

  return (
    <div
      role="img"
      aria-label={`Between ${formatIstTime(first.slot_time)} and ${formatIstTime(last.slot_time)} IST the slowest reading was ${formatPercent(lowest)} of free-flow speed`}
    >
      <ResponsiveContainer width="100%" height={HEIGHT_PX}>
        <AreaChart data={toChartPoints(points)} margin={{ top: EDGE_PX, right: 2, bottom: EDGE_PX, left: 0 }}>
          {signalGradient("trend-signal", EDGE_PX, HEIGHT_PX - EDGE_PX, floor)}
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="time" type="number" domain={["dataMin", "dataMax"]} hide />
          <YAxis
            domain={[floor, 1]}
            ticks={TICKS.filter((tick) => tick >= floor)}
            tickFormatter={formatPercent}
            interval={0}
            width={38}
            {...AXIS_PROPS}
          />
          <Tooltip content={<PointTooltip />} cursor={{ stroke: "var(--border-strong)" }} isAnimationActive={false} />
          <Area
            type="monotone"
            dataKey="ratio"
            baseValue={floor}
            stroke="url(#trend-signal)"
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
      <div className="readout flex justify-between pl-[38px] text-[11px] text-muted-foreground">
        <span>{formatIstTime(first.slot_time)}</span>
        <span>{formatIstTime(last.slot_time)} IST</span>
      </div>
    </div>
  )
}
