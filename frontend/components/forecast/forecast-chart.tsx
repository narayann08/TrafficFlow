"use client"

/**
 * forecast-chart.tsx: one day (Indian time) at one junction. The forecast is a quiet grey
 * dashed line; what was really measured so far is a solid line in the colour of its
 * level, like the history chart's. Straight segments join the half-hour slots, and
 * the axis starts just under the lowest value. Grid lines mark where levels start.
 */

import { useState } from "react"
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_PROPS, ChartTooltip, TooltipRow } from "@/components/charts/chart-tooltip"
import { axisFloor, axisTicks, LevelYTick, signalGradient } from "@/components/charts/signal-line"
import { LevelTag } from "@/components/ui/lamp"
import { useNow } from "@/hooks/use-now"
import { clock, formatPercent } from "@/lib/format"
import { levelOf } from "@/lib/levels"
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
  const measuredLevel = point.measured !== null ? levelOf(point.measured) : null
  return (
    <ChartTooltip title={clock(point.slot.local_time)}>
      <TooltipRow label="Forecast" value={formatPercent(point.forecast)} />
      <LevelTag level={point.slot.level} className="text-[12px]" />
      {point.measured !== null && measuredLevel && (
        <div className="mt-1.5 border-t border-border pt-1.5 space-y-1">
          <TooltipRow label="Measured" value={formatPercent(point.measured)} />
          <LevelTag level={measuredLevel} className="text-[12px]" />
        </div>
      )}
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

/** Find the start/end timestamps of the busiest 2-hour window (4 half-hour slots) to shade on the chart. */
function busiestBounds(points: Point[], busiest: string | null | undefined): [number, number] | null {
  if (!busiest || points.length < 4) return null
  const first = points[0].time
  const dayEnd = points[points.length - 1].time + HOUR_MS / 2
  // Parse "6–8 pm", "11 am–1 pm", "10 pm–midnight", "6:30–8:30 pm" so the band always matches the headline.
  const match = busiest.replace(/\u00a0/g, " ").match(/^(\d{1,2})(?::(\d{2}))?(?: (am|pm))?[–-](\d{1,2}|midnight)(?::(\d{2}))?(?: (am|pm))?$/i)
  if (match) {
    const endSuffix = match[6]?.toLowerCase()
    const startSuffix = match[3]?.toLowerCase() ?? endSuffix
    const toMinutes = (hourText: string, minuteText: string | undefined, suffix: string | undefined): number | null => {
      if (hourText.toLowerCase() === "midnight") return 24 * 60
      if (!suffix) return null
      const hour = Number(hourText) % 12 + (suffix === "pm" ? 12 : 0)
      return hour * 60 + Number(minuteText ?? 0)
    }
    const startMin = toMinutes(match[1], match[2], startSuffix)
    const endMin = toMinutes(match[4], match[5], endSuffix)
    if (startMin != null && endMin != null && endMin > startMin) {
      return [Math.max(first, first + startMin * 60_000), Math.min(dayEnd, first + endMin * 60_000)]
    }
  }
  // Fallback: lowest 4-slot window average.
  let bestIndex = 0
  let lowest = Infinity
  for (let index = 0; index <= points.length - 4; index++) {
    const average = (points[index].forecast + points[index + 1].forecast + points[index + 2].forecast + points[index + 3].forecast) / 4
    if (average < lowest) {
      lowest = average
      bestIndex = index
    }
  }
  return [points[bestIndex].time, Math.min(dayEnd, points[bestIndex].time + 2 * HOUR_MS)]
}

export function ForecastChart({ slots, busiest }: { slots: ForecastSlot[]; busiest?: string | null }) {
  const [height, setHeight] = useState(START_HEIGHT_PX)
  const now = useNow().getTime()
  if (slots.length === 0) return null
  const points: Point[] = slots.map((slot) => ({
    time: Date.parse(slot.slot_time),
    forecast: slot.predicted_ratio,
    measured: slot.actual_ratio,
    slot,
  }))
  const first = points[0].time
  const last = points[points.length - 1].time
  const dayEnd = last + HOUR_MS / 2
  const ticks = Array.from({ length: 8 }, (_, index) => first + index * 3 * HOUR_MS)
  const floor = axisFloor(points.flatMap((point) => (point.measured === null ? [point.forecast] : [point.forecast, point.measured])))
  const showNow = now >= first && now <= dayEnd
  // at the bottom: "Busiest" is written at the top, and now can be inside that window
  const nowLabelSide = last > first && (now - first) / (last - first) > 0.8 ? "insideBottomLeft" : "insideBottomRight"
  const busiestSpan = busiestBounds(points, busiest)
  const label = busiest
    ? `Half-hour traffic forecast for the day. Busiest expected window: ${busiest}.`
    : "Half-hour traffic forecast for the day. Free flow expected all day."

  return (
    <div className="h-64 w-full sm:h-80" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%" onResize={(_, newHeight) => setHeight(newHeight)}>
        <LineChart data={points} margin={{ top: TOP_PX, right: 6, bottom: 0, left: -4 }}>
          {signalGradient("forecast-signal", TOP_PX, height - AXIS_PX, floor)}
          <CartesianGrid stroke="var(--border)" vertical={false} />
          {busiestSpan && (
            <ReferenceArea
              x1={busiestSpan[0]}
              x2={busiestSpan[1]}
              fill="var(--foreground)"
              fillOpacity={0.045}
              strokeOpacity={0}
              label={{ value: "Busiest", position: "insideTop", fill: "var(--muted-foreground)", fontSize: 10, fontFamily: "var(--font-sans)" }}
            />
          )}
          <XAxis
            height={AXIS_PX}
            dataKey="time"
            type="number"
            scale="time"
            domain={[first, dayEnd]}
            ticks={ticks}
            minTickGap={28}
            tickFormatter={(time: number) => {
              const slot = slots[Math.round((time - first) / (HOUR_MS / 2))]
              return slot ? clock(slot.local_time) : ""
            }}
            {...AXIS_PROPS}
          />
          <YAxis domain={[floor, 1]} ticks={axisTicks(floor)} tick={<LevelYTick />} interval={0} allowDataOverflow width={48} {...AXIS_PROPS} />
          <Tooltip content={<SlotTooltip />} cursor={{ stroke: "var(--border-strong)" }} isAnimationActive={false} />
          {showNow && (
            <ReferenceLine
              x={now}
              stroke="var(--border-strong)"
              strokeDasharray="2 3"
              label={{ value: "Now", position: nowLabelSide, fill: "var(--muted-foreground)", fontSize: 11, fontFamily: "var(--font-sans)" }}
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
            activeDot={{ r: 3.5, fill: "var(--muted-foreground)", stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
          <Line
            type="linear"
            dataKey="measured"
            stroke="url(#forecast-signal)"
            strokeWidth={2.5}
            strokeLinecap="round"
            dot={false}
            activeDot={{ r: 4.5, fill: "var(--foreground)", stroke: "var(--card)", strokeWidth: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
