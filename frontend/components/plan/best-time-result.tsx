"use client"

/**
 * best-time-result.tsx: the trip planner's answer (GET /api/forecast/best-time).
 * First the answer as a sentence ("Leave at 7 am"; a later time is only suggested
 * when it saves at least a minute of a 10-minute drive), then what the choice means in
 * minutes: a 10-minute empty-road drive at the best time, the soonest time (today
 * only) and the busiest time. Last, every half hour of the window as a bar
 * (taller is freer), the best one in the accent colour.
 */

import { Check, Link2, TriangleAlert } from "lucide-react"
import { useState } from "react"
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_PROPS, ChartTooltip, TooltipRow } from "@/components/charts/chart-tooltip"
import { LevelTag } from "@/components/ui/lamp"
import { formatLongDate } from "@/lib/dates"
import { methodNote, roughNote } from "@/lib/forecast-method"
import { clock, clockRange, formatPercent, tripMinutes } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import { planLink, type SharedPlan } from "@/lib/plan-link"
import type { BestTimeOption, BestTimeResponse } from "@/lib/types"
import { cn } from "@/lib/utils"

const Y_TICKS = [0, 0.4, 0.6, 0.8, 1]
const NEUTRAL_BAR = "color-mix(in srgb, var(--foreground) 14%, transparent)"
const BUSIEST_BAR = "color-mix(in srgb, var(--foreground) 55%, transparent)"
const EXAMPLE_TRIP_MIN = 10
/** A later time has to save at least this much of the example drive to be worth waiting for. */
const MIN_WORTH_WAITING = 1

/** Unrounded minutes for the example drive, so two close times aren't split by rounding. */
function driveMinutes(ratio: number): number {
  return EXAMPLE_TRIP_MIN / Math.max(ratio, 0.05)
}

/** The end of a half hour: "21:30" -> "22:00", "23:30" -> "24:00". */
function slotEnd(time: string): string {
  const [hours, minutes] = time.split(":").map(Number)
  const end = hours * 60 + minutes + 30
  return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`
}

function OptionTooltip({ active, payload }: { active?: boolean; payload?: { payload?: BestTimeOption }[] }) {
  const option = payload?.[0]?.payload
  if (!active || !option) return null
  return (
    <ChartTooltip title={`Leave at ${clock(option.local_time)}`}>
      <TooltipRow label="Expected" value={formatPercent(option.average_ratio)} />
      <TooltipRow label={`${EXAMPLE_TRIP_MIN} min drive takes`} value={`${tripMinutes(option.average_ratio, EXAMPLE_TRIP_MIN)} min`} />
      <LevelTag level={option.level} className="pt-0.5 text-[12px]" />
    </ChartTooltip>
  )
}

function Row({ label, option, isBest, time }: { label: string; option: BestTimeOption; isBest?: boolean; time?: string }) {
  return (
    <tr className="border-t border-border">
      <th scope="row" className="py-3 pr-4 text-left text-[13px] font-normal text-muted-foreground">
        {label}
      </th>
      <td className={cn("readout py-3 pr-4 font-semibold", isBest && "text-accent")}>{time ?? clock(option.local_time)}</td>
      <td className="hidden py-3 pr-4 sm:table-cell">
        <LevelTag level={option.level} />
      </td>
      <td className="readout py-3 pr-4 text-right text-soft">{formatPercent(option.average_ratio)}</td>
      <td className="readout py-3 text-right font-semibold">{tripMinutes(option.average_ratio, EXAMPLE_TRIP_MIN)} min</td>
    </tr>
  )
}

/** Copies a link to this plan. If the browser refuses, the link is shown to copy by hand. */
function ShareLink({ plan }: { plan: SharedPlan }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle")
  const [link, setLink] = useState("")

  async function copy() {
    const url = planLink(window.location.origin, plan)
    setLink(url)
    try {
      await navigator.clipboard.writeText(url)
      setState("copied")
      window.setTimeout(() => setState("idle"), 2000)
    } catch {
      setState("failed")
    }
  }

  return (
    <div className="space-y-2">
      <button type="button" className="btn btn-secondary" onClick={copy}>
        {state === "copied" ? <Check className="size-4 text-accent" strokeWidth={2} aria-hidden /> : <Link2 className="size-4" strokeWidth={1.75} aria-hidden />}
        {state === "copied" ? "Link copied" : "Copy link to this plan"}
      </button>
      <span className="sr-only" role="status">
        {state === "copied" ? "Link copied" : ""}
      </span>
      {state === "failed" && (
        <div className="space-y-1">
          <p className="text-[13px] text-warning">Your browser didn&apos;t allow copying. Select the link below and copy it.</p>
          <input readOnly value={link} className="field text-[13px]" onFocus={(event) => event.currentTarget.select()} aria-label="Link to this plan" />
        </div>
      )}
    </div>
  )
}

/**
 * "Averaged over your route, each junction when you'd reach it: Paldi first, Nehru
 * Bridge about 12 min later." The minutes are an estimate from the distance.
 */
function arrivalNote(names: string[], minutes: number[]): string {
  if (minutes.length !== names.length) return ""
  const later = names.slice(1).map((name, index) => `${name} about ${minutes[index + 1]} min later`)
  return `Averaged over your route, each junction when you would reach it: ${names[0]} first, ${later.join(", ")} (estimated from the distance at city speeds).`
}

export function BestTimeResult({
  data,
  junctionCount,
  isToday,
  share,
  liveNow,
  names,
}: {
  data: BestTimeResponse
  junctionCount: number
  isToday: boolean
  share: SharedPlan
  /** The latest live reading of the same junctions, today only: the "leave now?" row. */
  liveNow?: BestTimeOption | null
  /** The route's junction names, in order. */
  names: string[]
}) {
  const inTimeOrder = [...data.options].sort((a, b) => a.local_time.localeCompare(b.local_time))
  const windowText = clockRange(inTimeOrder[0].local_time, slotEnd(inTimeOrder[inTimeOrder.length - 1].local_time))
  // A later time is only worth waiting for when it saves real minutes on the example drive.
  const isFlat = driveMinutes(data.worst.average_ratio) - driveMinutes(data.best.average_ratio) < MIN_WORTH_WAITING
  const subject = junctionCount > 1 ? "your route" : "this junction"
  const soonest = inTimeOrder[0]
  // the soonest half hour is as good as the best one: no reason to wait
  const goNow =
    !isFlat &&
    soonest.local_time !== data.best.local_time &&
    driveMinutes(soonest.average_ratio) - driveMinutes(data.best.average_ratio) < MIN_WORTH_WAITING
  const showSoonest = isToday && soonest.local_time !== data.best.local_time && soonest.local_time !== data.worst.local_time
  const saved = tripMinutes(data.worst.average_ratio, EXAMPLE_TRIP_MIN) - tripMinutes(data.best.average_ratio, EXAMPLE_TRIP_MIN)
  // "leave now?": the live reading against the best time, in minutes of a 10-minute drive
  const nowCost = liveNow ? tripMinutes(liveNow.average_ratio, EXAMPLE_TRIP_MIN) - tripMinutes(data.best.average_ratio, EXAMPLE_TRIP_MIN) : null

  return (
    <section className="panel space-y-6 p-5 sm:p-6" aria-live="polite">
      <div>
        <p className="text-[13px] text-muted-foreground">
          {formatLongDate(data.date)}, {windowText}
        </p>
        {isFlat ? (
          <>
            <h2 className="display mt-2 text-[32px] sm:text-[40px]">Any time works, leave when you&apos;re ready</h2>
            <p className="mt-3 max-w-xl text-[15px] leading-6 text-soft">
              Traffic at {subject} is expected to stay about the same all through this window, around{" "}
              <span className="font-semibold text-foreground">{formatPercent(data.best.average_ratio)}</span> of free-flow speed (
              {LEVELS[data.best.level].label.toLowerCase()}). Waiting for a better time saves less than a minute.
            </p>
          </>
        ) : goNow ? (
          <>
            <h2 className="display mt-2 text-[32px] sm:text-[40px]">
              {isToday ? "Leave when you're ready" : <>Leave at <span className="text-accent">{clock(soonest.local_time)}</span></>}
            </h2>
            <p className="mt-3 max-w-xl text-[15px] leading-6 text-soft">
              {isToday ? `Leaving at ${clock(soonest.local_time)}` : "That"} is within a minute of the freest time, at{" "}
              <span className="font-semibold text-foreground">{formatPercent(soonest.average_ratio)}</span> of free-flow speed (
              {LEVELS[soonest.level].label.toLowerCase()}), so there&apos;s no need to wait. Avoid {clock(data.worst.local_time)}, when it
              drops to <span className="font-semibold text-foreground">{formatPercent(data.worst.average_ratio)}</span> (
              {LEVELS[data.worst.level].label.toLowerCase()}).
            </p>
          </>
        ) : (
          <>
            <h2 className="display mt-2 text-[32px] sm:text-[40px]">
              Leave at <span className="text-accent">{clock(data.best.local_time)}</span>
            </h2>
            <p className="mt-3 max-w-xl text-[15px] leading-6 text-soft">
              That&apos;s when {subject} should be freest, at{" "}
              <span className="font-semibold text-foreground">{formatPercent(data.best.average_ratio)}</span> of free-flow speed (
              {LEVELS[data.best.level].label.toLowerCase()}). Avoid {clock(data.worst.local_time)}, when{" "}
              it drops to{" "}
              <span className="font-semibold text-foreground">{formatPercent(data.worst.average_ratio)}</span> (
              {LEVELS[data.worst.level].label.toLowerCase()}).
            </p>
          </>
        )}
      </div>

      {nowCost !== null && (
        <p className="-mt-2 text-[15px] leading-6 text-soft">
          {nowCost > 0 ? (
            <>
              Leaving now instead, a {EXAMPLE_TRIP_MIN}-minute drive takes about{" "}
              <span className="font-semibold text-foreground">{nowCost} min longer</span>, going by the latest reading.
            </>
          ) : (
            <>The latest reading is already as good as the best time, so leaving now is fine.</>
          )}
        </p>
      )}
      {roughNote(data) && (
        <p className="-mt-2 flex items-center gap-2 text-[13px] text-warning">
          <TriangleAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
          {roughNote(data)}
        </p>
      )}

      <table className="w-full text-sm">
        <caption className="pb-2 text-left text-[13px] leading-5 text-soft">
          How long a {EXAMPLE_TRIP_MIN}-minute empty-road drive takes
          {saved > 0 && (
            <>
              : <span className="font-semibold text-foreground">{saved} min less</span> at the best time than the busiest
            </>
          )}
        </caption>
        <thead className="sr-only">
          <tr>
            <th>When</th>
            <th>Leave at</th>
            <th>Level</th>
            <th>Speed vs empty road</th>
            <th>Drive time</th>
          </tr>
        </thead>
        <tbody>
          {liveNow && <Row label="Right now" option={liveNow} time="Now" />}
          <Row label="Best" option={data.best} isBest />
          {showSoonest && <Row label="Soonest" option={soonest} />}
          {!isFlat && <Row label="Busiest" option={data.worst} />}
        </tbody>
      </table>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-muted-foreground">
          <span className="font-semibold text-foreground">Every half hour</span>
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
          aria-label={`Expected traffic for each half hour, ${windowText}. Best ${clock(data.best.local_time)}, busiest ${clock(data.worst.local_time)}.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={inTimeOrder} margin={{ top: 8, right: 4, bottom: 0, left: -8 }} barCategoryGap={2}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="local_time" minTickGap={24} tickFormatter={clock} {...AXIS_PROPS} />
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
      <ShareLink plan={share} />
      <p className="text-[12px] leading-5 text-muted-foreground">
        {junctionCount > 1 ? `${arrivalNote(names, data.arrival_minutes)} ` : ""}
        {methodNote(data)}
      </p>
    </section>
  )
}
