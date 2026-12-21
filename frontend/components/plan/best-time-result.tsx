"use client"

/**
 * best-time-result.tsx: the trip planner's answer (GET /api/forecast/best-time).
 * First the answer on a guide sign ("Leave at 7 am"; a later time is only suggested
 * when it saves at least a minute of a 10-minute drive), standing in the sky of that
 * hour over a road at its forecast speed. Then what the choice means in
 * minutes: a 10-minute empty-road drive at the best time, the soonest time (today
 * only) and the busiest time. Then, for windows longer than 2 hours, every half
 * hour as a bar of drive minutes (shorter is better), the best one in the accent
 * colour. Last, for a route, when each junction is reached, as a small timeline.
 */

import { Check, Link2, TriangleAlert } from "lucide-react"
import { useRef, useState } from "react"
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_PROPS, ChartTooltip, TooltipRow } from "@/components/charts/chart-tooltip"
import { AheadArrow, phaseAt, Road, sceneStyle, SkyDecor, Skyline } from "@/components/home/city-scene"
import { LevelTag } from "@/components/ui/lamp"
import { useOnScreen } from "@/hooks/use-on-screen"
import { formatLongDate } from "@/lib/dates"
import { methodNote, roughNote } from "@/lib/forecast-method"
import { clock, clockRange, formatPercent, tripMinutes } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import { planLink, type SharedPlan } from "@/lib/plan-link"
import type { BestTimeOption, BestTimeResponse } from "@/lib/types"
import { cn } from "@/lib/utils"

const NEUTRAL_BAR = "color-mix(in srgb, var(--foreground) 14%, transparent)"
const BUSIEST_BAR = "color-mix(in srgb, var(--foreground) 55%, transparent)"
const EXAMPLE_TRIP_MIN = 10
/** A later time has to save at least this much of the example drive to be worth waiting for. */
const MIN_WORTH_WAITING = 1
/** Up to this many half hours, the table already shows everything a chart would. */
const MAX_OPTIONS_WITHOUT_CHART = 4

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

interface BarShapeProps {
  x?: number
  y?: number
  width?: number
  height?: number
  payload?: BestTimeOption & { minutes: number }
  bestTime: string
  worstTime: string
}

/** A neutral/accent drive-time bar anchored with a 3 px signal-level strip at its base. */
function DriveTimeBar({ x = 0, y = 0, width = 0, height = 0, payload, bestTime, worstTime }: BarShapeProps) {
  if (!payload || width <= 0 || height <= 0) return null
  const fill = payload.local_time === bestTime ? "var(--accent)" : payload.local_time === worstTime ? BUSIEST_BAR : NEUTRAL_BAR
  const radius = Math.min(3, width / 2, height)
  const stripHeight = Math.min(3, height)
  return (
    <g>
      <path
        d={`M${x},${y + height} V${y + radius} Q${x},${y} ${x + radius},${y} H${x + width - radius} Q${x + width},${y} ${x + width},${y + radius} V${y + height} Z`}
        fill={fill}
      />
      <rect x={x} y={y + height - stripHeight} width={width} height={stripHeight} fill={LEVELS[payload.level].fill} />
    </g>
  )
}

function OptionTooltip({ active, payload }: { active?: boolean; payload?: { payload?: BestTimeOption }[] }) {
  const option = payload?.[0]?.payload
  if (!active || !option) return null
  return (
    <ChartTooltip title={`Leave at ${clock(option.local_time)}`}>
      <TooltipRow label={`${EXAMPLE_TRIP_MIN} min drive takes`} value={`${tripMinutes(option.average_ratio, EXAMPLE_TRIP_MIN)}\u00a0min`} />
      <TooltipRow label="Speed vs empty road" value={formatPercent(option.average_ratio)} />
      <LevelTag level={option.level} className="pt-0.5 text-[12px]" />
    </ChartTooltip>
  )
}

function Row({ label, option, isBest, time }: { label: string; option: BestTimeOption; isBest?: boolean; time?: string }) {
  return (
    <tr className="border-t border-border">
      <th scope="row" className="py-3 pr-3 text-left text-[13px] font-normal text-muted-foreground sm:pr-4">
        {label}
      </th>
      <td className="py-3 pr-3 sm:pr-4">
        <span className={cn("readout block font-semibold", isBest && "text-accent")}>{time ?? clock(option.local_time)}</span>
        <LevelTag level={option.level} className="mt-0.5 text-[12px] sm:hidden" />
      </td>
      <td className="hidden py-3 pr-4 sm:table-cell">
        <LevelTag level={option.level} />
      </td>
      <td className="readout py-3 pr-3 text-right text-soft sm:pr-4">{formatPercent(option.average_ratio)}</td>
      <td className="readout py-3 text-right font-semibold">{tripMinutes(option.average_ratio, EXAMPLE_TRIP_MIN)}&nbsp;min</td>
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
 * The route as a timeline: each junction with the minutes after leaving the first
 * that you'd reach it, which is when its forecast is read. The minutes are an
 * estimate from the distance at city speeds.
 */
function RouteTimeline({ names, minutes }: { names: string[]; minutes: number[] }) {
  if (minutes.length !== names.length) return null
  return (
    <div className="space-y-2">
      <p className="text-[13px] text-soft">Each junction is counted when you&apos;d reach it</p>
      <ol className="flex flex-wrap items-start gap-y-3 text-[13px]">
        {names.map((name, index) => (
          <li key={`${name}-${index}`} className="flex items-start">
            {index > 0 && <span className="mx-3 mt-[7px] h-px w-6 bg-border-strong sm:w-10" aria-hidden />}
            <span className="flex flex-col">
              <span className="font-medium text-foreground">{name}</span>
              <span className="text-[12px] text-muted-foreground">{index === 0 ? "You set off" : `About ${minutes[index]}\u00a0min later`}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/**
 * The answer on a guide sign, under the sky of the hour it names (a 9:30 pm answer
 * stands in the night), over a road moving at that half hour's forecast speed.
 */
function AnswerSign({ when, title, detail, option }: { when: string; title: string; detail: string; option: BestTimeOption }) {
  const phase = phaseAt(option.local_time)
  const roadRef = useRef<HTMLDivElement>(null)
  const roadOnScreen = useOnScreen(roadRef)
  return (
    <div className="scene rounded-none" data-phase={phase} style={sceneStyle(phase)}>
      <div className="scene-sky relative">
        <SkyDecor phase={phase} size="card" />
        <Skyline night={phase === "night"} signal={false} className="absolute inset-x-0 bottom-0 h-[72px] w-full sm:h-[96px]" />
        <div className="relative z-10 px-3 pt-5 sm:px-8 sm:pt-7">
          {/* on phones the arrow stands above the words, so they keep the sign's width */}
          <div className="sign mx-auto flex max-w-[620px] flex-col gap-4 px-6 py-6 sm:flex-row sm:items-center sm:gap-7 sm:px-10 sm:py-8">
            <AheadArrow className="h-10 w-auto shrink-0 self-start sm:h-[72px] sm:self-auto" />
            <div className="min-w-0">
              <p className="text-[13px] text-white/75">{when}</p>
              <h2 className="display mt-1 text-[28px] text-white sm:text-[40px]">{title}</h2>
              <p className="mt-2 text-[15px] leading-6 text-pretty text-white/85">{detail}</p>
            </div>
          </div>
          {/* the sign's two posts, down to the road */}
          <div className="mx-auto flex h-8 w-2/5 max-w-[260px] justify-between sm:h-12" aria-hidden>
            <span className="w-2 bg-[var(--scene-post)]" />
            <span className="w-2 bg-[var(--scene-post)]" />
          </div>
        </div>
      </div>
      <div ref={roadRef} data-paused={!roadOnScreen}>
        <Road ratio={option.average_ratio} />
      </div>
    </div>
  )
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
  if (inTimeOrder.length === 0) return null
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
  // the soonest row: today, or whenever the sign tells you to leave then, so its time is in the table
  const showSoonest = (isToday || goNow) && soonest.local_time !== data.best.local_time && soonest.local_time !== data.worst.local_time
  const saved = tripMinutes(data.worst.average_ratio, EXAMPLE_TRIP_MIN) - tripMinutes(data.best.average_ratio, EXAMPLE_TRIP_MIN)
  // "leave now?": the live reading against the best time, in minutes of a 10-minute drive
  // bars are drive minutes on an axis from the empty-road time, so 80% against 84% is visible
  const bars = inTimeOrder.map((option) => ({ ...option, minutes: Math.round(driveMinutes(option.average_ratio) * 10) / 10 }))
  const bestMinutes = Math.round(driveMinutes(data.best.average_ratio) * 10) / 10
  const topMinutes = Math.max(EXAMPLE_TRIP_MIN + 1, Math.ceil(Math.max(...bars.map((bar) => bar.minutes))))
  const tickStep = Math.ceil((topMinutes - EXAMPLE_TRIP_MIN) / 5) // at most about 6 ticks
  const minuteTicks = Array.from({ length: Math.floor((topMinutes - EXAMPLE_TRIP_MIN) / tickStep) + 1 }, (_, index) => EXAMPLE_TRIP_MIN + index * tickStep)
  const nowCost = liveNow ? tripMinutes(liveNow.average_ratio, EXAMPLE_TRIP_MIN) - tripMinutes(data.best.average_ratio, EXAMPLE_TRIP_MIN) : null

  // The answer in words: the sign says when to leave and when not to; the table below has the figures.
  const avoid = `Avoid ${clock(data.worst.local_time)}, the busiest half hour.`
  const answer: { title: string; detail: string; option: BestTimeOption } = isFlat
    ? {
        title: "Any time works",
        detail: `Traffic at ${subject} should stay about the same all through this window. Waiting saves less than a minute.`,
        option: soonest,
      }
    : goNow
      ? {
          title: isToday ? "Leave when you're ready" : `Leave at ${clock(soonest.local_time)}`,
          detail: `${isToday ? `Leaving at ${clock(soonest.local_time)}` : "That"} is within a minute of the freest time, so there's no need to wait. ${avoid}`,
          option: soonest,
        }
      : { title: `Leave at ${clock(data.best.local_time)}`, detail: `That's when ${subject} should be freest. ${avoid}`, option: data.best }

  return (
    <section className="panel overflow-hidden" aria-live="polite">
      <AnswerSign when={`${formatLongDate(data.date)}, ${windowText}`} {...answer} />
      <div className="space-y-6 p-5 sm:p-6">
        {nowCost !== null && (
          <p className="text-[15px] leading-6 text-soft">
            {nowCost > 0 ? (
              <>
                Leaving now instead, a {EXAMPLE_TRIP_MIN}-minute drive takes about{" "}
                <span className="font-semibold text-foreground">{nowCost}&nbsp;min longer</span>, going by the latest reading.
              </>
            ) : (
              <>The latest reading is already as good as the best time, so leaving now is fine.</>
            )}
          </p>
        )}
        {roughNote(data) && (
          <p className={cn("flex items-center gap-2 text-[13px] text-warning", nowCost !== null && "-mt-3")}>
            <TriangleAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
            {roughNote(data)}
          </p>
        )}

        <table className="w-full text-sm">
          <caption className="pb-2 text-left text-[13px] leading-5 text-soft">
            How long a {EXAMPLE_TRIP_MIN}-minute empty-road drive takes
            {saved > 0 && (
              <>
                : <span className="font-semibold text-foreground">{saved}&nbsp;min less</span> at the best time than the busiest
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

        {inTimeOrder.length > MAX_OPTIONS_WITHOUT_CHART && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-muted-foreground">
              <span className="font-semibold text-foreground">The {EXAMPLE_TRIP_MIN}-minute drive, every half hour</span>
              <span className="flex items-center gap-2">
                <span className="size-2.5 rounded-[2px] bg-accent" aria-hidden />
                Best
              </span>
              <span className="flex items-center gap-2">
                <span className="size-2.5 rounded-[2px]" style={{ backgroundColor: BUSIEST_BAR }} aria-hidden />
                Busiest
              </span>
              <span>Shorter is better</span>
            </div>
            <div
              className="h-56 w-full sm:h-64"
              role="img"
              aria-label={`Expected traffic for each half hour, ${windowText}. Best ${clock(data.best.local_time)}, busiest ${clock(data.worst.local_time)}.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bars} margin={{ top: 8, right: 4, bottom: 0, left: -8 }} barCategoryGap={2}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="local_time" minTickGap={24} tickFormatter={clock} {...AXIS_PROPS} />
                  <YAxis
                    domain={[EXAMPLE_TRIP_MIN, topMinutes]}
                    ticks={minuteTicks}
                    interval={0}
                    allowDataOverflow
                    tickFormatter={(minutes: number) => `${minutes}\u00a0min`}
                    width={52}
                    {...AXIS_PROPS}
                  />
                  <Tooltip content={<OptionTooltip />} cursor={{ fill: "var(--muted)" }} isAnimationActive={false} />
                  <ReferenceLine y={bestMinutes} stroke="var(--accent)" strokeDasharray="4 4" strokeOpacity={0.55} />
                  {/* minPointSize: an empty-road half hour (exactly 10 min) still shows as a short bar */}
                  <Bar
                    dataKey="minutes"
                    minPointSize={4}
                    isAnimationActive={false}
                    shape={(props: unknown) => (
                      <DriveTimeBar
                        {...(props as Omit<BarShapeProps, "bestTime" | "worstTime">)}
                        bestTime={data.best.local_time}
                        worstTime={data.worst.local_time}
                      />
                    )}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
        {junctionCount > 1 && <RouteTimeline names={names} minutes={data.arrival_minutes} />}
        <ShareLink plan={share} />
        <p className="text-[12px] leading-5 text-muted-foreground">{methodNote(data)}</p>
      </div>
    </section>
  )
}
