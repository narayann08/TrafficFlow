/**
 * levels.ts: the UI's single source for congestion levels (label, colour,
 * description and where each level starts).
 *
 * Why it exists: the map, list, badges and charts must all agree. The ratio
 * thresholds match backend/app/levels.py (ratio = current / free-flow speed).
 */

import type { Level } from "@/lib/types"

export type { Level }

export interface LevelInfo {
  label: string
  description: string
  color: string
  textColor: string // readable text ON the colour (dark on yellow/green, white on reds)
  minRatio: number // the level applies from this ratio up to the next level's minRatio
}

const DARK_TEXT = "#020617"
const LIGHT_TEXT = "#ffffff"

export const LEVELS: Record<Level, LevelInfo> = {
  low: { label: "Low", description: "Free flowing", color: "#22c55e", textColor: DARK_TEXT, minRatio: 0.8 },
  normal: { label: "Normal", description: "Moderate", color: "#facc15", textColor: DARK_TEXT, minRatio: 0.6 },
  high: { label: "High", description: "Slow", color: "#dc2626", textColor: LIGHT_TEXT, minRatio: 0.4 },
  heavy: { label: "Heavy", description: "Jammed", color: "#991b1b", textColor: LIGHT_TEXT, minRatio: 0 },
}

/** Levels from best to worst, for legends and chart bands. */
export const LEVEL_ORDER: Level[] = ["low", "normal", "high", "heavy"]

/** Upper ratio of a level's band: the next better level's start (1.0 for "low"). */
export function levelMaxRatio(level: Level): number {
  const index = LEVEL_ORDER.indexOf(level)
  return index === 0 ? 1 : LEVELS[LEVEL_ORDER[index - 1]].minRatio
}
