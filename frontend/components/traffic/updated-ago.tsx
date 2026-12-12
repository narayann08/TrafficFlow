"use client"

/**
 * updated-ago.tsx: "updated 7 min ago", in amber when the reading is stale.
 * Client-only text (it depends on the clock), so it never causes hydration mismatches.
 */

import { useNow } from "@/hooks/use-now"
import { formatAgo, minutesAgo } from "@/lib/format"
import { cn } from "@/lib/utils"

export function UpdatedAgo({ isoUtc, isStale, className }: { isoUtc: string; isStale: boolean; className?: string }) {
  const now = useNow()
  return (
    <span className={cn(isStale ? "font-medium text-warning" : "text-muted-foreground", className)}>
      updated {formatAgo(minutesAgo(isoUtc, now))}
      {isStale && ", data delayed"}
    </span>
  )
}
