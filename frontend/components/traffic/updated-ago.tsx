"use client"

/**
 * updated-ago.tsx: "updated 7 min ago", in amber when the reading is stale.
 * Client-only text (it depends on the clock), so it never causes hydration mismatches.
 */

import { useNow } from "@/hooks/use-now"
import { formatAgo, minutesAgo } from "@/lib/format"
import { cn } from "@/lib/utils"

export function UpdatedAgo({
  isoUtc,
  isStale,
  onDark = false,
  className,
}: {
  isoUtc: string
  isStale: boolean
  onDark?: boolean
  className?: string
}) {
  const now = useNow()
  const staleClass = onDark ? "text-[#f5c451]" : "text-[#8a5c00]"
  const freshClass = onDark ? "text-white/70" : "text-muted-foreground"
  return (
    <span className={cn(isStale ? `font-semibold ${staleClass}` : freshClass, className)}>
      updated {formatAgo(minutesAgo(isoUtc, now))}
      {isStale && ", data delayed"}
    </span>
  )
}
