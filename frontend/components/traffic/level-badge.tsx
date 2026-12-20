/**
 * level-badge.tsx: a level as lamp + word (never colour alone). Kept as the
 * name most components import; the look lives in components/ui/lamp.tsx.
 */

import { LevelTag } from "@/components/ui/lamp"
import type { Level } from "@/lib/levels"

export function LevelBadge({ level, className }: { level: Level; className?: string }) {
  return <LevelTag level={level} className={className} />
}
