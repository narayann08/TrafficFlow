/**
 * level-badge.tsx: coloured badge that always shows the level as text too
 * (never colour alone). Colours come from lib/levels.ts.
 */

import { LEVELS, type Level } from "@/lib/levels"
import { cn } from "@/lib/utils"

export function LevelBadge({ level, className }: { level: Level; className?: string }) {
  const { label, color, textColor } = LEVELS[level]
  return (
    <span
      className={cn("inline-block rounded px-2 py-0.5 text-xs font-bold tracking-wide", className)}
      style={{ backgroundColor: color, color: textColor }}
    >
      {label.toUpperCase()}
    </span>
  )
}
