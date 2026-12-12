/**
 * levels.ts: the UI's single source for congestion levels (label, colour,
 * description and where each level starts).
 *
 * Why it exists: the map, list, badges and charts must all agree. The ratio
 * thresholds match backend/app/levels.py (ratio = current / free-flow speed).
 * Colours are tuned for the light theme; each has a text colour with enough contrast.
 */

import type { Level } from "@/lib/types"

export type { Level }

export interface LevelInfo {
  label: string
  description: string
  cityPhrase: string // finishes "Ahmedabad is ..."
  color: string
  textColor: string // readable text ON the colour
  minRatio: number // the level applies from this ratio up to the next level's minRatio
}

const INK = "#15204a"
const WHITE = "#ffffff"

export const LEVELS: Record<Level, LevelInfo> = {
  low: {
    label: "Low", description: "Free flowing", cityPhrase: "moving freely",
    color: "#16834a", textColor: WHITE, minRatio: 0.8,
  },
  normal: {
    label: "Normal", description: "Moderate", cityPhrase: "busy but moving",
    color: "#e8a200", textColor: INK, minRatio: 0.6,
  },
  high: {
    label: "High", description: "Slow", cityPhrase: "running slow",
    color: "#c93a21", textColor: WHITE, minRatio: 0.4,
  },
  heavy: {
    label: "Heavy", description: "Jammed", cityPhrase: "jammed",
    color: "#7f1d2d", textColor: WHITE, minRatio: 0,
  },
}

/** Levels from best to worst, for legends and chart bands. */
export const LEVEL_ORDER: Level[] = ["low", "normal", "high", "heavy"]

/** Upper ratio of a level's band: the next better level's start (1.0 for "low"). */
export function levelMaxRatio(level: Level): number {
  const index = LEVEL_ORDER.indexOf(level)
  return index === 0 ? 1 : LEVELS[LEVEL_ORDER[index - 1]].minRatio
}
