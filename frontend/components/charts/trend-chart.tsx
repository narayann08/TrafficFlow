"use client"

/**
 * trend-chart.tsx: a small, axis-free line of one junction's congestion ratio,
 * used on the Live page. Missing slots stay as gaps, like in history-chart.tsx.
 */

import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis } from "recharts"
import { toChartPoints } from "@/components/charts/history-chart"
import { formatIstTime, formatPercent } from "@/lib/format"
import type { HistoryPoint } from "@/lib/types"

export function TrendChart({ points }: { points: HistoryPoint[] }) {
  const first = points[0]
  const last = points[points.length - 1]
  const lowest = Math.min(...points.map((point) => point.congestion_ratio))

  return (
    <div role="img" aria-label={`Between ${formatIstTime(first.slot_time)} and ${formatIstTime(last.slot_time)} IST the slowest reading was ${formatPercent(lowest)} of free-flow speed`}>
      <div className="h-28 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={toChartPoints(points)} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <XAxis dataKey="time" type="number" domain={["dataMin", "dataMax"]} hide />
            <YAxis domain={[0, 1]} hide />
            <Area type="monotone" dataKey="ratio" stroke="var(--accent)" strokeWidth={2} fill="var(--accent)" fillOpacity={0.08} dot={false} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="readout mt-1 flex justify-between text-xs text-muted-foreground">
        <span>{formatIstTime(first.slot_time)}</span>
        <span>{formatIstTime(last.slot_time)} IST</span>
      </div>
    </div>
  )
}
