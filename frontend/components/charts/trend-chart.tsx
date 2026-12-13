"use client"

/**
 * trend-chart.tsx: one junction's last 24 hours as a small signal-coloured line,
 * used on the Live page. Missing slots stay as gaps, like in history-chart.tsx.
 */

import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from "recharts"
import { aloneDot, signalGradient, toChartPoints } from "@/components/charts/signal-line"
import { formatIstTime, formatPercent } from "@/lib/format"
import type { HistoryPoint } from "@/lib/types"

const HEIGHT_PX = 132
const EDGE_PX = 6 // room above and below so the line is never cut off
const USUAL_FLOOR = 0.4 // the axis starts at 40% unless the junction was jammed
const TICKS = [0, 0.4, 0.6, 0.8, 1]

export function TrendChart({ points }: { points: HistoryPoint[] }) {
  const first = points[0]
  const last = points[points.length - 1]
  const lowest = Math.min(...points.map((point) => point.congestion_ratio))
  const floor = lowest < USUAL_FLOOR ? 0 : USUAL_FLOOR

  return (
    <div role="img" aria-label={`Between ${formatIstTime(first.slot_time)} and ${formatIstTime(last.slot_time)} IST the slowest reading was ${formatPercent(lowest)} of free-flow speed`}>
      <ResponsiveContainer width="100%" height={HEIGHT_PX}>
        <LineChart data={toChartPoints(points)} margin={{ top: EDGE_PX, right: 4, bottom: EDGE_PX, left: 0 }}>
          {signalGradient("trend-signal", EDGE_PX, HEIGHT_PX - EDGE_PX, floor)}
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="time" type="number" domain={["dataMin", "dataMax"]} hide />
          <YAxis
            domain={[floor, 1]}
            ticks={TICKS.filter((tick) => tick >= floor)}
            tickFormatter={formatPercent}
            interval={0}
            width={40}
            stroke="var(--muted-foreground)"
            fontSize={11}
            tickLine={false}
            axisLine={false}
          />
          <Line
            type="monotone"
            dataKey="ratio"
            stroke="url(#trend-signal)"
            strokeWidth={2.5}
            strokeLinecap="round"
            dot={aloneDot}
            activeDot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
      <div className="readout flex justify-between pl-10 text-xs text-muted-foreground">
        <span>{formatIstTime(first.slot_time)}</span>
        <span>{formatIstTime(last.slot_time)} IST</span>
      </div>
    </div>
  )
}
