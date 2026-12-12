"use client"

/**
 * status-strip.tsx: the thin bar above the header that shows the real service
 * status from GET /api/health (refreshed every 60 s). Rules:
 *   ok                         -> green "Live, updated 7 min ago"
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

const TONE_STYLES: Record<Tone, { dot: string; strip: string }> = {
  green: { dot: "bg-[var(--level-low)]", strip: "bg-secondary" },
  amber: { dot: "bg-warning", strip: "bg-warning/15" },
  red: { dot: "bg-destructive", strip: "bg-destructive/15" },
  grey: { dot: "bg-muted-foreground", strip: "bg-secondary" },
}

/** Pick the strip colour and text for one /api/health answer. */
function describeHealth(health: HealthResponse): { tone: Tone; text: string } {
  const minutes = health.data?.minutes_since_last_reading
  if (health.status === "ok") {
    return { tone: "green", text: minutes == null ? "Live" : `Live, updated ${formatAgo(minutes)}` }
  }
  if (health.status === "degraded" && health.data && !health.data.is_fresh) {
    const when = minutes == null ? "no data yet" : `last update ${formatAgo(minutes)}`
    return { tone: "amber", text: `Data delayed, ${when}` }
  }
  if (health.status === "degraded") return { tone: "green", text: "Live" }
  return { tone: "red", text: "Service unavailable" }
}

export function StatusStrip() {
  const { data, error, isLoading } = useHealth()
  const { tone, text } = isLoading
    ? { tone: "grey" as const, text: "Checking the data…" }
    : error || !data
      ? { tone: "red" as const, text: "Service unavailable" }
      : describeHealth(data)
  const styles = TONE_STYLES[tone]

  return (
    <div className={cn("border-b border-border text-[13px]", styles.strip)}>
      <p className="mx-auto flex max-w-[1400px] items-center justify-center gap-x-2 px-4 py-2 text-center" role="status">
        <span className="relative flex size-2 shrink-0" aria-hidden>
          {tone === "green" && (
            <span className={cn("absolute inset-0 animate-ping rounded-full opacity-60 motion-reduce:hidden", styles.dot)} />
          )}
          <span className={cn("relative size-2 rounded-full", styles.dot)} />
        </span>
        <span className="font-medium">{text}.</span>
        <Link href="/about" className="hidden underline underline-offset-4 hover:text-accent sm:inline">
          Readings every 30 minutes
        </Link>
      </p>
    </div>
  )
}
