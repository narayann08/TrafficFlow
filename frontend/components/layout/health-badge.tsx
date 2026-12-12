"use client"

/**
 * health-badge.tsx: the real status badge in the header, from GET /api/health
 * (refreshed every 60 s). Replaces v1's always-green badge. Rules:
 *   ok                         -> green "Live · updated 7 min ago"
 *   degraded and not fresh     -> amber "Data delayed · last update 82 min ago"
 *   degraded but fresh         -> green "Live"
 *   down or request failed     -> red   "Service unavailable"
 */

import { useHealth } from "@/hooks/use-api"
import { formatAgo } from "@/lib/format"
import type { HealthResponse } from "@/lib/types"

type Tone = "green" | "amber" | "red" | "grey"

const TONE_CLASSES: Record<Tone, { dot: string; text: string }> = {
  green: { dot: "bg-green-500 animate-pulse", text: "border-green-600/50 text-green-500" },
  amber: { dot: "bg-amber-400", text: "border-amber-500/50 text-amber-400" },
  red: { dot: "bg-red-500", text: "border-red-600/50 text-red-400" },
  grey: { dot: "bg-muted-foreground", text: "border-border text-muted-foreground" },
}

/** Pick the badge colour and text for one /api/health answer. */
function describeHealth(health: HealthResponse): { tone: Tone; text: string } {
  const minutes = health.data?.minutes_since_last_reading
  if (health.status === "ok") {
    return { tone: "green", text: minutes == null ? "Live" : `Live · updated ${formatAgo(minutes)}` }
  }
  if (health.status === "degraded" && health.data && !health.data.is_fresh) {
    const when = minutes == null ? "no data yet" : `last update ${formatAgo(minutes)}`
    return { tone: "amber", text: `Data delayed · ${when}` }
  }
  if (health.status === "degraded") return { tone: "green", text: "Live" }
  return { tone: "red", text: "Service unavailable" }
}

export function HealthBadge() {
  const { data, error, isLoading } = useHealth()
  const { tone, text } = isLoading
    ? { tone: "grey" as const, text: "Checking…" }
    : error || !data
      ? { tone: "red" as const, text: "Service unavailable" }
      : describeHealth(data)

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${TONE_CLASSES[tone].text}`}
      role="status"
    >
      <span className={`size-2 shrink-0 rounded-full ${TONE_CLASSES[tone].dot}`} aria-hidden />
      {text}
    </span>
  )
}
