"use client"

/**
 * health-badge.tsx: the real status badge in the header, from GET /api/health
 * (refreshed every 60 s). Rules:
 *   ok                         -> green "Live, updated 7 min ago"
 *   degraded and not fresh     -> amber "Data delayed, last update 82 min ago"
 *   degraded but fresh         -> green "Live"
 *   down or request failed     -> red   "Service unavailable"
 */

import { useHealth } from "@/hooks/use-api"
import { formatAgo } from "@/lib/format"
import type { HealthResponse } from "@/lib/types"

type Tone = "green" | "amber" | "red" | "grey"

const TONE_CLASSES: Record<Tone, { dot: string; badge: string }> = {
  green: { dot: "bg-[#16834a]", badge: "bg-[#e3f2ea] text-[#0f5f35]" },
  amber: { dot: "bg-[#e8a200]", badge: "bg-[#fbf0d4] text-[#7a5400]" },
  red: { dot: "bg-[#c93a21]", badge: "bg-[#f9e1dc] text-[#8e2512]" },
  grey: { dot: "bg-muted-foreground", badge: "bg-muted text-muted-foreground" },
}

/** Pick the badge colour and text for one /api/health answer. */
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

export function HealthBadge() {
  const { data, error, isLoading } = useHealth()
  const { tone, text } = isLoading
    ? { tone: "grey" as const, text: "Checking…" }
    : error || !data
      ? { tone: "red" as const, text: "Service unavailable" }
      : describeHealth(data)

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold sm:gap-2 sm:px-3 sm:text-[13px] ${TONE_CLASSES[tone].badge}`}
      role="status"
    >
      <span className="relative flex size-2" aria-hidden>
        {tone === "green" && (
          <span className={`absolute inset-0 animate-ping rounded-full opacity-60 motion-reduce:hidden ${TONE_CLASSES.green.dot}`} />
        )}
        <span className={`relative size-2 rounded-full ${TONE_CLASSES[tone].dot}`} />
      </span>
      {text}
    </span>
  )
}
