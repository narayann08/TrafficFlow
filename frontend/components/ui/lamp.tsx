/**
 * lamp.tsx: the site's one signature detail. A small signal lamp in a level's
 * colour, always next to the level's word (never colour alone).
 *
 *   <Lamp level="high" />           the dot on its own, beside other text
 *   <LevelTag level="high" />        lamp + "High", the word in the level's text colour
 */

import { LEVELS, type Level } from "@/lib/levels"
import { cn } from "@/lib/utils"

export function Lamp({ level, className, dim }: { level: Level; className?: string; dim?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full ring-2 ring-[color-mix(in_srgb,var(--c)_22%,transparent)]", className)}
      style={{ "--c": LEVELS[level].fill, backgroundColor: "var(--c)", opacity: dim ? 0.45 : 1 } as React.CSSProperties}
    />
  )
}

export function LevelTag({
  level,
  className,
  description,
}: {
  level: Level
  className?: string
  description?: boolean // "Slow" instead of "High"
}) {
  const info = LEVELS[level]
  return (
    <span className={cn("inline-flex items-center gap-2 text-[13px] font-medium", className)} style={{ color: info.color }}>
      <Lamp level={level} />
      {description ? info.description : info.label}
    </span>
  )
}
