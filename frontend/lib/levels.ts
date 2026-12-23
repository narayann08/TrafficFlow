/**
 * levels.ts: the UI's single source for congestion levels (label, colour,
 * description and where each level starts).
 *
 * Why it exists: the map, list, badges and charts must all agree. The ratio
 * thresholds match backend/app/levels.py (ratio = current / free-flow speed).
 * Colours are CSS variables (app/globals.css), each readable as text on the
 * page background (WCAG AA).
 */

import type { Level } from "@/lib/types"

export type { Level }

export interface LevelInfo {
  label: string // the level's name on screen, the same word everywhere
  description: string // one line explaining it, for the legend
  cityPhrase: string // finishes "Ahmedabad is ..."
  color: string // for text: a CSS colour such as "var(--level-low)", usable in style props and SVG
  fill: string // for bars, dots, lines and markers: the brighter lamp colour
  pulse: boolean // slow and jammed junctions get a label with their % on the map
  minRatio: number // the level applies from this ratio up to the next level's minRatio
}

export const LEVELS: Record<Level, LevelInfo> = {
  low: {
    label: "Free flow", description: "Close to empty-road speed", cityPhrase: "moving freely",
    color: "var(--level-low)", fill: "var(--lamp-low)", pulse: false, minRatio: 0.8,
  },
  normal: {
    label: "Moderate", description: "Busy, but moving", cityPhrase: "busy but moving",
    color: "var(--level-normal)", fill: "var(--lamp-normal)", pulse: false, minRatio: 0.6,
  },
  high: {
    label: "Slow", description: "Well below empty-road speed", cityPhrase: "running slow",
    color: "var(--level-high)", fill: "var(--lamp-high)", pulse: true, minRatio: 0.4,
  },
  heavy: {
    label: "Jammed", description: "Stop and go", cityPhrase: "jammed",
    color: "var(--level-heavy)", fill: "var(--lamp-heavy)", pulse: true, minRatio: 0,
  },
}

/** Levels from best to worst, for legends and chart bands. */
export const LEVEL_ORDER: Level[] = ["low", "normal", "high", "heavy"]

/** The level a ratio falls in, by the same thresholds as backend/app/levels.py. */
export function levelOf(ratio: number): Level {
  return LEVEL_ORDER.find((level) => ratio >= LEVELS[level].minRatio) ?? "heavy"
}

/** Upper ratio of a level's band: the next better level's start (1.0 for "low"). */
export function levelMaxRatio(level: Level): number {
  const index = LEVEL_ORDER.indexOf(level)
  return index === 0 ? 1 : LEVELS[LEVEL_ORDER[index - 1]].minRatio
}

/** A see-through version of a colour, e.g. tint(LEVELS.low.color, 8) for a badge background. */
export function tint(color: string, percent: number): string {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`
}

const MIN_ROUTE_RATIO = 0.05

/**
 * How long a route takes at one moment's readings, and its speed against empty roads.
 * `emptyMinutes` is when each junction is reached on empty roads. A leg is as slow as its
 * two ends, so a jam counts for the time it adds. The same sum as drive() in the backend's trips.py.
 */
export function routeNow(ratios: number[], emptyMinutes: number[]): { minutes: number[]; ratio: number } {
  const slowness = ratios.map((ratio) => 1 / Math.max(ratio, MIN_ROUTE_RATIO))
  const minutes = [0]
  for (let index = 1; index < ratios.length; index++) {
    const leg = emptyMinutes[index] - emptyMinutes[index - 1]
    minutes.push(minutes[index - 1] + (leg * (slowness[index - 1] + slowness[index])) / 2)
  }
  const total = minutes[minutes.length - 1]
  return { minutes, ratio: total === 0 ? ratios[0] : Math.min(emptyMinutes[ratios.length - 1] / total, 1) }
}
