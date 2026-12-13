"use client"

/**
 * status-chip.tsx: the small chip in the header that shows the real service
 * status from GET /api/health (refreshed every 60 s). Rules:
 *   ok                         -> green "Updated 7 min ago"
 *   degraded and not fresh     -> amber "Data delayed, last update 82 min ago"
 *   degraded but fresh         -> green "Live"
 *   down or request failed     -> red   "Service unavailable"
 */

import Link from "next/link"
import { useHealth } from "@/hooks/use-api"
import { formatAgo } from "@/lib/format"
import type { HealthResponse } from "@/lib/types"
import { cn } from "@/lib/utils"

type Tone = "green" | "amber" | "red" | "grey"

const TONE_STYLES: Record<Tone, { dot: string; chip: string }> = {
  green: { dot: "bg-[var(--level-low)]", chip: "border-border bg-card" },
  amber: { dot: "bg-warning", chip: "border-warning/40 bg-warning/10" },
  red: { dot: "bg-destructive", chip: "border-destructive/40 bg-destructive/10" },
  grey: { dot: "bg-muted-foreground", chip: "border-border bg-card" },
}

/** Pick the chip colour and text for one /api/health answer. */
function describeHealth(health: HealthResponse): { tone: Tone; text: string } {
  const minutes = health.data?.minutes_since_last_reading
  if (health.status === "ok") {
    return { tone: "green", text: minutes == null ? "Live" : `Updated ${formatAgo(minutes)}` }
  }
  if (health.status === "degraded" && health.data && !health.data.is_fresh) {
    const when = minutes == null ? "no data yet" : `last update ${formatAgo(minutes)}`
    return { tone: "amber", text: `Data delayed, ${when}` }
  }
  if (health.status === "degraded") return { tone: "green", text: "Live" }
  return { tone: "red", text: "Service unavailable" }
}

export function StatusChip({ className }: { className?: string }) {
  const { data, error, isLoading } = useHealth()
  const { tone, text } = isLoading
    ? { tone: "grey" as const, text: "Checking the data…" }
    : error || !data
      ? { tone: "red" as const, text: "Service unavailable" }
      : describeHealth(data)
  const styles = TONE_STYLES[tone]

  return (
    <Link
      href="/about"
      title="Readings are saved every 30 minutes"
      className={cn("inline-flex min-h-9 items-center gap-2 rounded-[10px] border px-3 py-1 text-[13px] font-medium", styles.chip, className)}
    >
      <span className="relative flex size-2 shrink-0" aria-hidden>
        {tone === "green" && (
          <span className={cn("absolute inset-0 animate-ping rounded-full opacity-60 motion-reduce:hidden", styles.dot)} />
        )}
        <span className={cn("relative size-2 rounded-full", styles.dot)} />
      </span>
      {/* "Updated" is dropped on phones so the header stays on one line. */}
      <span role="status">
        {text.startsWith("Updated ") ? (
          <>
            <span className="max-sm:sr-only">Updated </span>
            {text.slice("Updated ".length)}
          </>
        ) : (
          text
        )}
      </span>
    </Link>
  )
}
