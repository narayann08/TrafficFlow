"use client"

/**
 * best-time-result.tsx: the trip planner's answer (GET /api/forecast/best-time):
 * the best and the busiest time to leave in words first, then every half hour
 * of the window as a bar (taller is freer), the best one in the accent colour.
 */

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_PROPS, ChartTooltip, TooltipRow } from "@/components/charts/chart-tooltip"
import { LevelTag } from "@/components/ui/lamp"
import { formatLongDate } from "@/lib/dates"
import { methodNote } from "@/lib/forecast-method"
import { formatPercent } from "@/lib/format"
import type { BestTimeOption, BestTimeResponse } from "@/lib/types"
import { cn } from "@/lib/utils"

const Y_TICKS = [0, 0.4, 0.6, 0.8, 1]
const NEUTRAL_BAR = "color-mix(in srgb, var(--foreground) 14%, transparent)"
const BUSIEST_BAR = "color-mix(in srgb, var(--foreground) 55%, transparent)"

function OptionTooltip({ active, payload }: { active?: boolean; payload?: { payload?: BestTimeOption }[] }) {
  const option = payload?.[0]?.payload
  if (!active || !option) return null
  return (
    <ChartTooltip title={`Leave at ${option.local_time} IST`}>
      <TooltipRow label="Expected" value={formatPercent(option.average_ratio)} />
      <LevelTag level={option.level} className="pt-0.5 text-[12px]" />
    </ChartTooltip>
  )
}

function Answer({ title, option, isBest }: { title: string; option: BestTimeOption; isBest?: boolean }) {
  return (
    <div className={cn("rounded-[12px] p-5", isBest ? "bg-[color-mix(in_srgb,var(--accent)_8%,var(--card))] ring-1 ring-[color-mix(in_srgb,var(--accent)_25%,transparent)]" : "bg-muted/70")}>
      <p className="text-[13px] text-soft">{title}</p>
      <p className={cn("figure readout mt-3 text-[44px]", isBest && "text-accent")}>{option.local_time}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <LevelTag level={option.level} />
        <span className="readout text-[12px] text-muted-foreground">{formatPercent(option.average_ratio)} of free flow</span>
      </div>
    </div>
  )
}

export function BestTimeResult({ data, junctionCount }: { data: BestTimeResponse; junctionCount: number }) {
  const inTimeOrder = [...data.options].sort((a, b) => a.local_time.localeCompare(b.local_time))
  const isFlat = data.best.average_ratio - data.worst.average_ratio < 0.02
  const across = junctionCount > 1 ? ` Averaged over your ${junctionCount} junctions.` : ""

  return (
    <section className="panel space-y-6 p-5 sm:p-6" aria-live="polite">
      <div>
        <h2 className="font-medium">{formatLongDate(data.date)}</h2>
        <p className="mt-1 text-sm leading-6 text-soft">
          {isFlat ? "Traffic is expected to be about the same all through this window." : `Leaving at the best time instead of the busiest saves the most delay.${across}`}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Answer title="Best time to leave" option={data.best} isBest />
        <Answer title="Busiest time, avoid if you can" option={data.worst} />
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-muted-foreground">
          <span className="flex items-center gap-2">
            <span className="size-2.5 rounded-[2px] bg-accent" aria-hidden />
            Best
          </span>
          <span className="flex items-center gap-2">
            <span className="size-2.5 rounded-[2px]" style={{ backgroundColor: BUSIEST_BAR }} aria-hidden />
            Busiest
          </span>
          <span>Taller is freer</span>
        </div>
        <div
          className="h-56 w-full sm:h-64"
          role="img"
          aria-label={`Expected traffic for each half hour from ${inTimeOrder[0].local_time}. Best ${data.best.local_time}, busiest ${data.worst.local_time}.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={inTimeOrder} margin={{ top: 8, right: 4, bottom: 0, left: -8 }} barCategoryGap={2}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="local_time" minTickGap={20} {...AXIS_PROPS} />
              <YAxis domain={[0, 1]} ticks={Y_TICKS} tickFormatter={formatPercent} width={44} {...AXIS_PROPS} />
              <Tooltip content={<OptionTooltip />} cursor={{ fill: "var(--muted)" }} isAnimationActive={false} />
              <Bar dataKey="average_ratio" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                {inTimeOrder.map((option) => (
                  <Cell
                    key={option.local_time}
                    fill={
                      option.local_time === data.best.local_time
                        ? "var(--accent)"
                        : option.local_time === data.worst.local_time
                          ? BUSIEST_BAR
                          : NEUTRAL_BAR
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <p className="text-[12px] leading-5 text-muted-foreground">{methodNote(data)}</p>
    </section>
  )
}
