"use client"

/**
 * best-time-result.tsx: the trip planner's answer (GET /api/forecast/best-time):
 * the best and the busiest time to leave in words first, then every half hour
 * of the window as a bar in the colour of its level.
 */

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { LevelBadge } from "@/components/traffic/level-badge"
import { formatLongDate } from "@/lib/dates"
import { methodNote } from "@/lib/forecast-method"
import { formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { BestTimeOption, BestTimeResponse } from "@/lib/types"

const Y_TICKS = [0, 0.4, 0.6, 0.8, 1]
const AXIS_GREY = "var(--muted-foreground)"

function OptionTooltip({ active, payload }: { active?: boolean; payload?: { payload?: BestTimeOption }[] }) {
  const option = payload?.[0]?.payload
  if (!active || !option) return null
  return (
    <div className="panel space-y-1.5 rounded-xl px-3 py-2.5 text-xs shadow-lg">
      <p className="font-medium">
        Leave at <span className="readout">{option.local_time}</span> IST
      </p>
      <p className="flex items-center gap-2">
        <LevelBadge level={option.level} /> <span className="readout">{formatPercent(option.average_ratio)}</span>
      </p>
      <p className="text-muted-foreground">of free-flow speed, expected</p>
    </div>
  )
}

function Answer({ title, option, note }: { title: string; option: BestTimeOption; note: string }) {
  return (
    <div className="space-y-2 rounded-xl bg-muted/60 p-4">
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className="figure readout text-4xl">{option.local_time}</p>
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <LevelBadge level={option.level} />
        <span className="text-muted-foreground">
          {formatPercent(option.average_ratio)} of free-flow speed. {note}
        </span>
      </p>
    </div>
  )
}

export function BestTimeResult({ data, junctionCount }: { data: BestTimeResponse; junctionCount: number }) {
  const inTimeOrder = [...data.options].sort((a, b) => a.local_time.localeCompare(b.local_time))
  const isFlat = data.best.average_ratio - data.worst.average_ratio < 0.02
  const across = junctionCount > 1 ? ` Averaged over your ${junctionCount} junctions.` : ""

  return (
    <section className="panel space-y-5 p-5 sm:p-6">
      <div>
        <h2 className="font-semibold">{formatLongDate(data.date)}</h2>
        <p className="text-sm text-muted-foreground">
          {isFlat ? "Traffic is expected to be about the same all through this window." : `Leaving at the best time instead of the busiest saves the most delay.${across}`}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Answer title="Best time to leave" option={data.best} note="The freest half hour." />
        <Answer title="Busiest time" option={data.worst} note="Avoid if you can." />
      </div>
      <div className="h-56 w-full sm:h-64" role="img" aria-label={`Expected traffic for each half hour from ${inTimeOrder[0].local_time}. Best ${data.best.local_time}, busiest ${data.worst.local_time}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={inTimeOrder} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap={2}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="local_time" stroke={AXIS_GREY} fontSize={11} tickLine={false} axisLine={false} minTickGap={16} />
            <YAxis domain={[0, 1]} ticks={Y_TICKS} tickFormatter={formatPercent} stroke={AXIS_GREY} fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip content={<OptionTooltip />} cursor={{ fill: "var(--muted)" }} />
            <Bar dataKey="average_ratio" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {inTimeOrder.map((option) => (
                <Cell
                  key={option.local_time}
                  fill={LEVELS[option.level].fill}
                  stroke={option.local_time === data.best.local_time ? "var(--foreground)" : "none"}
                  strokeWidth={2}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted-foreground">
        Taller is freer. The outlined bar is the best time. {methodNote(data)}
      </p>
    </section>
  )
}
