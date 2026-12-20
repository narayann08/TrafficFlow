/**
 * level-badge.tsx: a level as lamp + word (never colour alone). Kept as the
 * name most components import; the look lives in components/ui/lamp.tsx.
 */

import { LevelTag } from "@/components/ui/lamp"
import type { Level } from "@/lib/levels"

export function LevelBadge({ level, className, description }: { level: Level; className?: string; description?: boolean }) {
  return <LevelTag level={level} className={className} description={description} />
}
