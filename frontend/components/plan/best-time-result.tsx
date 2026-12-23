"use client"

/**
 * best-time-result.tsx: the trip planner's answer (GET /api/forecast/best-time).
 * First the answer on a guide sign ("Leave at 7 am"; a later time is only suggested
 * when it is clearly freer), standing in the sky of that hour over a road at its
 * forecast speed. Then the figures behind it: the speed compared with empty roads
 * at the best time, the soonest time (today only) and the busiest time, the same
 * percentage as everywhere else on the site. Then, for windows longer than 2 hours,
 * every half hour as a bar of that speed (taller is freer), the best one in the
 * accent colour. Last, for a route, when each junction is reached, as a small timeline.
 * A route of two or three junctions also gets its trip time in minutes, everywhere above.
 */

import { Check, Link2, TriangleAlert } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AXIS_PROPS, ChartTooltip, TooltipRow } from "@/components/charts/chart-tooltip"
import { axisFloor, axisTicks, LevelYTick } from "@/components/charts/signal-line"
import { AheadArrow, phaseAt, Road, sceneStyle, SkyDecor, Skyline } from "@/components/home/city-scene"
import { LevelTag } from "@/components/ui/lamp"
import { useOnScreen } from "@/hooks/use-on-screen"
import { formatLongDate } from "@/lib/dates"
import { methodNote, roughNote } from "@/lib/forecast-method"
import { clock, clockRange, formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import { planLink, type SharedPlan } from "@/lib/plan-link"
import type { BestTimeOption, BestTimeResponse } from "@/lib/types"
import { cn } from "@/lib/utils"

const NEUTRAL_BAR = "color-mix(in srgb, var(--foreground) 14%, transparent)"
const BUSIEST_BAR = "color-mix(in srgb, var(--foreground) 55%, transparent)"
/**
 * A later time is worth waiting for only when it takes at least this much off a trip,
 * counted in empty-road trips: 0.1 is a tenth of the time the trip takes on empty roads.
 */
const WORTH_WAITING = 0.1
/** Up to this many half hours, the table already shows everything a chart would. */
const MAX_OPTIONS_WITHOUT_CHART = 4

/**
 * How many times longer than on empty roads a trip takes at this speed: 1 at free
 * flow, 2 at half speed. Two of them subtracted give the time saved, so the same
 * gap in percent counts for more on slow roads than on free ones.
 */
function slowdown(ratio: number): number {
  return 1 / Math.max(ratio, 0.05)
}

/** True when leaving at `later` instead of `sooner` saves enough to be worth it. */
function isWorthWaiting(sooner: BestTimeOption, later: BestTimeOption): boolean {
  return slowdown(sooner.average_ratio) - slowdown(later.average_ratio) >= WORTH_WAITING
}

/** "about 17 min": the whole trip, from the first junction to the last. */
function aboutMinutes(option: BestTimeOption): string {
  return `about ${option.arrival_minutes[option.arrival_minutes.length - 1]}\u00a0min`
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
  payload?: BestTimeOption
  bestTime: string
  worstTime: string
}

/** A neutral/accent speed bar anchored with a 3 px signal-level strip at its base. */
function SpeedBar({ x = 0, y = 0, width = 0, height = 0, payload, bestTime, worstTime }: BarShapeProps) {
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
      {option.arrival_minutes.length > 1 && <TooltipRow label="Trip" value={aboutMinutes(option)} />}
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
      {option.arrival_minutes.length > 1 && (
        <td className="readout py-3 pr-3 text-right font-semibold sm:pr-6">{option.arrival_minutes[option.arrival_minutes.length - 1]}&nbsp;min</td>
      )}
      <td className="readout py-3 text-right font-semibold">{formatPercent(option.average_ratio)}</td>
    </tr>
  )
}

/** Copies a link to this plan. If the browser refuses, the link is shown to copy by hand. */
function ShareLink({ plan }: { plan: SharedPlan }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle")
  const [link, setLink] = useState("")
  const resetTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(resetTimer.current), [])

  async function copy() {
    const url = planLink(window.location.origin, plan)
    setLink(url)
    clearTimeout(resetTimer.current)
    try {
      await navigator.clipboard.writeText(url)
      setState("copied")
      resetTimer.current = setTimeout(() => setState("idle"), 2000)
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
 * that you'd reach it, which is when its forecast is read.
 */
function RouteTimeline({ names, option }: { names: string[]; option: BestTimeOption }) {
  const minutes = option.arrival_minutes
  if (minutes.length !== names.length) return null
  return (
    <div className="space-y-2">
      <p className="text-[13px] text-soft">Leaving at {clock(option.local_time)}, each junction is counted when you&apos;d reach it</p>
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
  const isRoute = junctionCount > 1
  const inTimeOrder = [...data.options].sort((a, b) => a.local_time.localeCompare(b.local_time))
  if (inTimeOrder.length === 0) return null
  const windowText = clockRange(inTimeOrder[0].local_time, slotEnd(inTimeOrder[inTimeOrder.length - 1].local_time))
  // A later time is only worth waiting for when it is clearly freer.
  const isFlat = !isWorthWaiting(data.worst, data.best)
  const where = isRoute ? "on your route" : "at this junction"
  const soonest = inTimeOrder[0]
  // the soonest half hour is as good as the best one: no reason to wait
  const goNow = !isFlat && soonest.local_time !== data.best.local_time && !isWorthWaiting(soonest, data.best)
  // the soonest row: today, or whenever the sign tells you to leave then, so its time is in the table
  const showSoonest = (isToday || goNow) && soonest.local_time !== data.best.local_time && soonest.local_time !== data.worst.local_time
  // the bars' axis starts just under the slowest half hour, so 80% against 84% is visible
  const floor = axisFloor(inTimeOrder.map((option) => option.average_ratio))
  // "leave now?": the live reading against the best time
  const nowIsSlower = liveNow ? isWorthWaiting(liveNow, data.best) : null

  // The answer in words: the sign says when to leave and when not to; the table below has the figures.
  const avoid = `Avoid ${clock(data.worst.local_time)}, the busiest half hour${isRoute ? `: ${aboutMinutes(data.worst)}` : ""}.`
  const answer: { title: string; detail: string; option: BestTimeOption } = isFlat
    ? {
        title: "Any time works",
        detail: isRoute
          ? `Your route should take ${aboutMinutes(soonest)} all through this window, so there's no better time to wait for.`
          : "Traffic at this junction should stay about the same all through this window, so there's no better time to wait for.",
        option: soonest,
      }
    : goNow
      ? {
          title: isToday ? "Leave when you're ready" : `Leave at ${clock(soonest.local_time)}`,
          detail: isRoute
            ? `Leaving at ${clock(soonest.local_time)}, your route should take ${aboutMinutes(soonest)}, almost as little as at the best time. ${avoid}`
            : `${isToday ? `Leaving at ${clock(soonest.local_time)}` : "That"} is almost as free as the best time, so there's no need to wait. ${avoid}`,
          option: soonest,
        }
      : {
          title: `Leave at ${clock(data.best.local_time)}`,
          detail: `${isRoute ? `That's when your route should be quickest: ${aboutMinutes(data.best)}.` : "That's when this junction should be freest."} ${avoid}`,
          option: data.best,
        }

  return (
    <section className="panel overflow-hidden" aria-live="polite">
      <AnswerSign when={`${formatLongDate(data.date)}, ${windowText}`} {...answer} />
      <div className="space-y-6 p-5 sm:p-6">
        {liveNow && (
          <p className="text-[15px] leading-6 text-soft">
            {nowIsSlower && isRoute ? (
              <>
                Right now your route takes <span className="font-semibold text-foreground">{aboutMinutes(liveNow)}</span>. At{" "}
                {clock(data.best.local_time)} it should take {aboutMinutes(data.best)}.
              </>
            ) : nowIsSlower ? (
              <>
                Right now traffic {where} moves at{" "}
                <span className="font-semibold text-foreground">{formatPercent(liveNow.average_ratio)} of empty-road speed</span>. At{" "}
                {clock(data.best.local_time)} it should be {formatPercent(data.best.average_ratio)}.
              </>
            ) : (
              <>The latest reading is already about as good as the best time, so leaving now is fine.</>
            )}
          </p>
        )}
        {roughNote(data) && (
          <p className={cn("flex items-center gap-2 text-[13px] text-warning", liveNow && "-mt-3")}>
            <TriangleAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
            {roughNote(data)}
          </p>
        )}

        <table className="w-full text-sm">
          <caption className="pb-2 text-left text-[13px] leading-5 text-soft">
            {isRoute
              ? `From ${names[0]} to ${names[names.length - 1]}, ${data.distance_km}\u00a0km: how long it takes, and the speed compared with empty roads`
              : "Speed at this junction, compared with empty roads"}
          </caption>
          <thead className="sr-only">
            <tr>
              <th>When</th>
              <th>Leave at</th>
              <th>Level</th>
              {isRoute && <th>Trip time</th>}
              <th>Speed vs empty road</th>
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
              <span className="font-semibold text-foreground">Speed every half hour</span>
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
                  <YAxis domain={[floor, 1]} ticks={axisTicks(floor)} tick={<LevelYTick />} interval={0} allowDataOverflow width={48} {...AXIS_PROPS} />
                  <Tooltip content={<OptionTooltip />} cursor={{ fill: "var(--muted)" }} isAnimationActive={false} />
                  <ReferenceLine y={data.best.average_ratio} stroke="var(--accent)" strokeDasharray="4 4" strokeOpacity={0.55} />
                  <Bar
                    dataKey="average_ratio"
                    isAnimationActive={false}
                    shape={(props: unknown) => (
                      <SpeedBar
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
        {isRoute && <RouteTimeline names={names} option={answer.option} />}
        <ShareLink plan={share} />
        <p className="text-[12px] leading-5 text-muted-foreground">
          {isRoute
            ? "Trip times are estimates by car between your first and last junction, not from door to door."
            : "Add the next junction on your way to see how long the trip takes."}{" "}
          {methodNote(data)}
        </p>
      </div>
    </section>
  )
}
