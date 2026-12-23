/**
 * signal-line.tsx: the parts both line charts share, so the line itself is the
 * traffic light: it is green, yellow, orange or red depending on its height
 * (current ÷ free-flow speed). Thresholds and colours come from lib/levels.ts.
 */

import { LEVEL_ORDER, LEVELS, levelMaxRatio } from "@/lib/levels"
import type { HistoryPoint } from "@/lib/types"

const SLOT_MS = 30 * 60_000 // collection interval (COLLECT_INTERVAL_MIN = 30)
const GAP_AFTER_MS = SLOT_MS * 1.5 // a longer jump between points means slots are missing

export interface ChartPoint {
  time: number // when the reading was taken, ms since epoch (UTC)
  ratio: number | null // null = deliberate gap in the line
  isAlone?: boolean // no neighbour on either side, so no line reaches it: draw a dot
  point?: HistoryPoint
}

/**
 * Turn API points into chart points, adding a null wherever slots are missing. Points
 * stand at the time they were taken; gaps are judged by slot, as a late reading isn't a gap.
 */
export function toChartPoints(points: HistoryPoint[]): ChartPoint[] {
  const slots = points.map((point) => Date.parse(point.slot_time))
  const times = points.map((point) => Date.parse(point.fetched_at))
  const isGapBefore = (index: number) => index > 0 && slots[index] - slots[index - 1] > GAP_AFTER_MS
  const chartPoints: ChartPoint[] = []
  points.forEach((point, index) => {
    if (isGapBefore(index)) chartPoints.push({ time: times[index] - 1, ratio: null })
    const startsRun = index === 0 || isGapBefore(index)
    const endsRun = index === points.length - 1 || isGapBefore(index + 1)
    chartPoints.push({ time: times[index], ratio: point.congestion_ratio, isAlone: startsRun && endsRun, point })
  })
  return chartPoints
}

/**
 * The bottom of the percentage axis: the lowest value, rounded down to a 10%
 * step, so the lines use the plot's height instead of floating over an empty third.
 */
export function axisFloor(values: number[]): number {
  if (values.length === 0) return 0
  return Math.max(0, Math.floor((Math.min(...values) - 0.02) * 10) / 10)
}

/** Axis ticks from the floor up: the floor itself, then each level's start above it, then 100%. */
export function axisTicks(floor: number): number[] {
  const starts = LEVEL_ORDER.map((level) => LEVELS[level].minRatio).filter((ratio) => ratio > floor + 0.05)
  return [floor, ...starts.sort((a, b) => a - b), 1]
}

/** Position of a ratio in the plot, as an SVG gradient offset (0 = top, 1 = bottom). */
function offsetOf(ratio: number, minRatio: number): number {
  return Math.min(1, Math.max(0, (1 - ratio) / (1 - minRatio)))
}

/**
 * Vertical gradient with hard steps at the level thresholds. `top` and `bottom`
 * are the plot's edges in pixels. Called as a function (not <SignalGradient />)
 * because Recharts only renders plain SVG elements among its children.
 */
export function signalGradient(id: string, top: number, bottom: number, minRatio = 0) {
  return (
    <defs>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={top} y2={bottom}>
        {LEVEL_ORDER.flatMap((level) => [
          <stop key={`${level}-from`} offset={offsetOf(levelMaxRatio(level), minRatio)} stopColor={LEVELS[level].fill} />,
          <stop key={`${level}-to`} offset={offsetOf(LEVELS[level].minRatio, minRatio)} stopColor={LEVELS[level].fill} />,
        ])}
      </linearGradient>
    </defs>
  )
}

/** Recharts `dot` renderer: only readings with no neighbours get a dot. */
export function aloneDot(props: { cx?: number; cy?: number; index?: number; payload?: ChartPoint }) {
  const { cx, cy, index, payload } = props
  if (!payload?.isAlone || !payload.point || cx == null || cy == null) return <g key={index} />
  return <circle key={index} cx={cx} cy={cy} r={3.5} fill={LEVELS[payload.point.level].fill} />
}

const THRESHOLD_FILL: Record<number, string> = {
  0.8: LEVELS.low.fill,
  0.6: LEVELS.normal.fill,
  0.4: LEVELS.high.fill,
}

/** Y-axis tick with a quiet signal dot at each level threshold (80%, 60%, 40%). */
export function LevelYTick(props: { x?: number; y?: number; payload?: { value?: number } }) {
  const { x = 0, y = 0, payload } = props
  const value = payload?.value
  if (value == null) return null
  const fill = THRESHOLD_FILL[Math.round(value * 100) / 100]
  return (
    <g transform={`translate(${x},${y})`}>
      {fill && <circle cx={-4} cy={0} r={2.5} fill={fill} />}
      <text
        x={fill ? -10 : -4}
        y={0}
        dy={3.5}
        textAnchor="end"
        fill="var(--muted-foreground)"
        fontSize={11}
        fontFamily="var(--font-sans)"
      >
        {`${Math.floor(value * 100 + 1e-6)}%`}
      </text>
    </g>
  )
}
