"use client"

/**
 * forecast-chart.tsx: one day (Indian time) at one junction. The forecast is a quiet grey
 * dashed line; what was really measured so far is a solid line in the colour of its
 * level, like the history chart's. Straight segments join the half-hour slots, and
 * the axis starts just under the lowest value. Grid lines mark where levels start.
 */

import { useState } from "react"
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_PROPS, ChartTooltip, TooltipRow } from "@/components/charts/chart-tooltip"
import { axisFloor, axisTicks, signalGradient } from "@/components/charts/signal-line"
import { LevelTag } from "@/components/ui/lamp"
import { useNow } from "@/hooks/use-now"
import { clock, formatPercent } from "@/lib/format"
import type { ForecastSlot } from "@/lib/types"

const TOP_PX = 8
const AXIS_PX = 30
const START_HEIGHT_PX = 320
const HOUR_MS = 3_600_000

interface Point {
  time: number
  forecast: number
  measured: number | null
  slot: ForecastSlot
}

function SlotTooltip({ active, payload }: { active?: boolean; payload?: { payload?: Point }[] }) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null
  return (
    <ChartTooltip title={clock(point.slot.local_time)}>
      <TooltipRow label="Forecast" value={formatPercent(point.forecast)} />
      {point.measured !== null && <TooltipRow label="Measured" value={formatPercent(point.measured)} />}
      <LevelTag level={point.slot.level} className="pt-0.5 text-[12px]" />
    </ChartTooltip>
  )
}

/** Legend: line samples drawn like the lines themselves, so identity is never colour alone. */
export function ForecastLegend({ hasMeasured }: { hasMeasured: boolean }) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-muted-foreground">
      <span className="inline-flex items-center gap-2">
        <svg width="22" height="6" aria-hidden>
          <line x1="1" y1="3" x2="21" y2="3" stroke="var(--muted-foreground)" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />
        </svg>
        Forecast
      </span>
      {hasMeasured && (
        <span className="inline-flex items-center gap-2">
          <svg width="22" height="6" aria-hidden>
            <line x1="1" y1="3" x2="8" y2="3" stroke="var(--lamp-low)" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="8" y1="3" x2="15" y2="3" stroke="var(--lamp-normal)" strokeWidth="2.5" />
            <line x1="15" y1="3" x2="21" y2="3" stroke="var(--lamp-heavy)" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          Measured, coloured by level
        </span>
      )}
    </div>
  )
}

export function ForecastChart({ slots }: { slots: ForecastSlot[] }) {
  const [height, setHeight] = useState(START_HEIGHT_PX)
  const now = useNow().getTime()
  const points: Point[] = slots.map((slot) => ({
    time: Date.parse(slot.slot_time),
    forecast: slot.predicted_ratio,
    measured: slot.actual_ratio,
    slot,
  }))
  const first = points[0].time
  const last = points[points.length - 1].time
  const ticks = Array.from({ length: 8 }, (_, index) => first + index * 3 * HOUR_MS)
  const floor = axisFloor(points.flatMap((point) => (point.measured === null ? [point.forecast] : [point.forecast, point.measured])))
  const showNow = now >= first && now <= last + HOUR_MS / 2

  return (
    <div className="h-64 w-full sm:h-80">
      <ResponsiveContainer width="100%" height="100%" onResize={(_, newHeight) => setHeight(newHeight)}>
        <LineChart data={points} margin={{ top: TOP_PX, right: 4, bottom: 0, left: -8 }}>
          {signalGradient("forecast-signal", TOP_PX, height - AXIS_PX, floor)}
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis
            height={AXIS_PX}
            dataKey="time"
            type="number"
            scale="time"
            domain={[first, last]}
            ticks={ticks}
            tickFormatter={(time: number) => {
              const slot = slots[Math.round((time - first) / (HOUR_MS / 2))]
              return slot ? clock(slot.local_time) : ""
            }}
            {...AXIS_PROPS}
          />
          <YAxis domain={[floor, 1]} ticks={axisTicks(floor)} interval={0} allowDataOverflow tickFormatter={formatPercent} width={44} {...AXIS_PROPS} />
          <Tooltip content={<SlotTooltip />} cursor={{ stroke: "var(--border-strong)" }} isAnimationActive={false} />
          {showNow && (
            <ReferenceLine
              x={now}
              stroke="var(--border-strong)"
              strokeDasharray="2 3"
              label={{ value: "Now", position: "insideTopRight", fill: "var(--muted-foreground)", fontSize: 11, fontFamily: "var(--font-sans)" }}
            />
          )}
          <Line
            type="linear"
            dataKey="forecast"
            stroke="var(--muted-foreground)"
            strokeWidth={2}
            strokeDasharray="5 4"
            strokeLinecap="round"
            dot={false}
            activeDot={{ r: 4, fill: "var(--foreground)", stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
          <Line
            type="linear"
            dataKey="measured"
            stroke="url(#forecast-signal)"
            strokeWidth={2.5}
            strokeLinecap="round"
            dot={false}
            activeDot={false}
            connectNulls={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
