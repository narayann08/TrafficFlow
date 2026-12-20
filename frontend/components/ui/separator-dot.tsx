/**
 * separator-dot.tsx: the small dot between two bits of meta text ("Live • 6 pm reading").
 * Drawn, not typed: Overpass's middle dot sits tight against the next word.
 */

import { cn } from "@/lib/utils"

export function SeparatorDot({ className }: { className?: string }) {
  return <span className={cn("mx-2 inline-block size-[3px] shrink-0 rounded-full bg-current align-middle opacity-60", className)} aria-hidden />
}
