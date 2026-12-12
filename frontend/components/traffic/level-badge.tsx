/**
 * level-badge.tsx: coloured pill that always shows the level as a word too
 * (never colour alone). Colours come from lib/levels.ts.
 */

import { LEVELS, type Level } from "@/lib/levels"
import { cn } from "@/lib/utils"

export function LevelBadge({ level, className }: { level: Level; className?: string }) {
  const { label, color, textColor } = LEVELS[level]
  return (
    <span
      className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-bold leading-5", className)}
      style={{ backgroundColor: color, color: textColor }}
    >
      {label}
    </span>
  )
}
