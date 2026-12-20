"use client"

/**
 * forecast-chart.tsx: one IST day at one junction. The forecast is a dashed line
 * in the colour of its level (like the history chart's line); what was really
 * measured so far is a solid line in text ink. Grid lines mark where levels start.
 */

import { useState } from "react"
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { signalGradient } from "@/components/charts/signal-line"
import { LevelBadge } from "@/components/traffic/level-badge"
import { useNow } from "@/hooks/use-now"
import { formatPercent } from "@/lib/format"
import type { ForecastSlot } from "@/lib/types"

const Y_TICKS = [0, 0.4, 0.6, 0.8, 1]
const TOP_PX = 8
const AXIS_PX = 30
const START_HEIGHT_PX = 320
const HOUR_MS = 3_600_000
const AXIS_GREY = "var(--muted-foreground)"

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
    <div className="panel space-y-1.5 rounded-xl px-3 py-2.5 text-xs shadow-lg">
      <p className="font-medium">
        <span className="readout">{point.slot.local_time}</span> IST
      </p>
      <p className="flex items-center gap-2">
        Forecast <LevelBadge level={point.slot.level} />
        <span className="readout">{formatPercent(point.forecast)}</span>
      </p>
      {point.measured !== null && (
        <p>
          Measured <span className="readout font-medium">{formatPercent(point.measured)}</span>
        </p>
      )}
      <p className="text-muted-foreground">of free-flow speed</p>
    </div>
  )
}

/** Legend: line samples drawn like the lines themselves, so identity is never colour alone. */
export function ForecastLegend({ hasMeasured }: { hasMeasured: boolean }) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-2">
        <svg width="22" height="6" aria-hidden>
          <line x1="1" y1="3" x2="21" y2="3" stroke="var(--muted-foreground)" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />
        </svg>
        Forecast (coloured by level)
      </span>
      {hasMeasured && (
        <span className="inline-flex items-center gap-2">
          <svg width="22" height="6" aria-hidden>
            <line x1="1" y1="3" x2="21" y2="3" stroke="var(--foreground)" strokeWidth="2" strokeLinecap="round" />
          </svg>
          Measured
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
  const showNow = now >= first && now <= last + HOUR_MS / 2
  const axisProps = { stroke: AXIS_GREY, fontSize: 11, tickLine: false, axisLine: false }

  return (
    <div className="h-64 w-full sm:h-80">
      <ResponsiveContainer width="100%" height="100%" onResize={(_, newHeight) => setHeight(newHeight)}>
        <LineChart data={points} margin={{ top: TOP_PX, right: 8, bottom: 0, left: -12 }}>
          {signalGradient("forecast-signal", TOP_PX, height - AXIS_PX)}
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis
            height={AXIS_PX}
            dataKey="time"
            type="number"
            scale="time"
            domain={[first, last]}
            ticks={ticks}
            tickFormatter={(time: number) => slots[Math.round((time - first) / (HOUR_MS / 2))]?.local_time ?? ""}
            {...axisProps}
          />
          <YAxis domain={[0, 1]} ticks={Y_TICKS} tickFormatter={formatPercent} {...axisProps} />
          <Tooltip content={<SlotTooltip />} cursor={{ stroke: "var(--border-strong)" }} />
          {showNow && (
            <ReferenceLine
              x={now}
              stroke="var(--border-strong)"
              strokeDasharray="2 3"
              label={{ value: "Now", position: "insideTopRight", fill: AXIS_GREY, fontSize: 11 }}
            />
          )}
          <Line
            type="monotone"
            dataKey="forecast"
            stroke="url(#forecast-signal)"
            strokeWidth={2.5}
            strokeDasharray="6 5"
            strokeLinecap="round"
            dot={false}
            activeDot={{ r: 5, fill: "var(--foreground)", stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="measured"
            stroke="var(--foreground)"
            strokeWidth={2}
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
