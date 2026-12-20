"use client"

/**
 * status-chip.tsx: the data status in the header, from GET /api/health
 * (refreshed every 60 s). Rules:
 *   ok                         -> green "Updated 7 min ago"
 *   degraded and not fresh     -> amber "Data delayed, 82 min ago"
 *   degraded but fresh         -> green "Live"
 *   down or request failed     -> red   "Service unavailable"
 */

import Link from "next/link"
import { useHealth } from "@/hooks/use-api"
import { formatAgo } from "@/lib/format"
import type { HealthResponse } from "@/lib/types"
import { cn } from "@/lib/utils"

type Tone = "green" | "amber" | "red" | "grey"

const DOT: Record<Tone, string> = {
  green: "var(--lamp-low)",
  amber: "var(--lamp-normal)",
  red: "var(--lamp-heavy)",
  grey: "var(--muted-foreground)",
}

/** Pick the dot colour and text for one /api/health answer. */
function describeHealth(health: HealthResponse): { tone: Tone; text: string; short: string } {
  const minutes = health.data?.minutes_since_last_reading
  if (health.status === "ok") {
    return minutes == null
      ? { tone: "green", text: "Live", short: "Live" }
      : { tone: "green", text: `Updated ${formatAgo(minutes)}`, short: formatAgo(minutes) }
  }
  if (health.status === "degraded" && health.data && !health.data.is_fresh) {
    const when = minutes == null ? "no data yet" : formatAgo(minutes)
    return { tone: "amber", text: `Data delayed, ${when}`, short: "Delayed" }
  }
  if (health.status === "degraded") return { tone: "green", text: "Live", short: "Live" }
  return { tone: "red", text: "Service unavailable", short: "Offline" }
}

export function StatusChip({ className }: { className?: string }) {
  const { data, error, isLoading } = useHealth()
  const { tone, text, short } = isLoading
    ? { tone: "grey" as const, text: "Checking the data", short: "Checking" }
    : error || !data
      ? { tone: "red" as const, text: "Service unavailable", short: "Offline" }
      : describeHealth(data)

  return (
    <Link
      href="/about"
      title="Readings are saved every 30 minutes"
      className={cn(
        "inline-flex h-8 items-center gap-2 rounded-[8px] px-2.5 text-[13px] text-soft transition-colors duration-150 hover:bg-muted hover:text-foreground",
        tone === "amber" && "text-warning",
        tone === "red" && "text-destructive",
        className,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: DOT[tone] }} aria-hidden />
      <span role="status" className="readout text-[12px]">
        <span className="max-sm:hidden">{text}</span>
        <span className="sm:hidden">{short}</span>
      </span>
    </Link>
  )
}
