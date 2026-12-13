/**
 * level-badge.tsx: tinted pill with a dot that always shows the level as a word
 * too (never colour alone). Colours come from lib/levels.ts.
 */

import { LEVELS, tint, type Level } from "@/lib/levels"
import { cn } from "@/lib/utils"

export function LevelBadge({ level, className }: { level: Level; className?: string }) {
  const { label, color, fill } = LEVELS[level]
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold", className)}
      style={{ color, backgroundColor: tint(color, 9), boxShadow: `inset 0 0 0 1px ${tint(color, 22)}` }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: fill }} aria-hidden />
      {label}
    </span>
  )
}
