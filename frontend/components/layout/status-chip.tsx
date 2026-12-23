"use client"

/**
 * status-chip.tsx: the header's clock and data status, from GET /api/health
 * (refreshed every 60 s). It names the reading the site shows instead of "N min ago":
 * readings come every 30 minutes, so the reading's own time is what people need.
 *   fresh                      -> green "Live · 6 pm reading"
 *   not fresh                  -> amber "Delayed · last reading 4 pm"
 *   down or request failed     -> red   "Offline"
 */

import { SeparatorDot } from "@/components/ui/separator-dot"
import Link from "next/link"
import { useHealth } from "@/hooks/use-api"
import { useNowIst } from "@/hooks/use-now-ist"
import { clock, formatIstTime } from "@/lib/format"
import type { HealthResponse } from "@/lib/types"
import { cn } from "@/lib/utils"

type Tone = "green" | "amber" | "red" | "grey"

const DOT: Record<Tone, string> = {
  green: "var(--lamp-low)",
  amber: "var(--lamp-normal)",
  red: "var(--lamp-heavy)",
  grey: "var(--muted-foreground)",
}

/** Pick the dot colour and words for one /api/health answer. */
function describeHealth(health: HealthResponse): { tone: Tone; label: string; detail: string | null } {
  const last = health.data?.last_fetched_at
  if (health.status === "down") return { tone: "red", label: "Offline", detail: null }
  if (health.data && !health.data.is_fresh) {
    return { tone: "amber", label: "Delayed", detail: last ? `last reading ${formatIstTime(last)}` : "no readings yet" }
  }
  return { tone: "green", label: "Live", detail: last ? `${formatIstTime(last)} reading` : null }
}

export function StatusChip({ className }: { className?: string }) {
  const { data, error, isLoading } = useHealth()
  const now = useNowIst()
  const { tone, label, detail } = isLoading
    ? { tone: "grey" as const, label: "Checking", detail: null }
    : error || !data
      ? { tone: "red" as const, label: "Offline", detail: null }
      : describeHealth(data)

  return (
    <Link
      href="/model#updates"
      title="A new reading of every junction is saved every 30 minutes"
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-[8px] sm:gap-2.5 px-2.5 text-[13px] text-soft transition-colors duration-150 hover:bg-muted hover:text-foreground",
        className,
      )}
    >
      {now && (
        <>
          <time className="readout font-semibold text-foreground" aria-label={`It is ${clock(now)} in Ahmedabad`}>
            {clock(now)}
          </time>
          <span
            className={cn("h-3.5 w-px bg-border-strong", tone !== "amber" && tone !== "red" && "max-sm:hidden")}
            aria-hidden
          />
        </>
      )}
      <span role="status" className="inline-flex items-center gap-1.5">
        <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: DOT[tone] }} aria-hidden />
        {/* on phones a healthy status is just the dot, beside the clock; problems keep their word */}
        <span
          className={cn(
            "font-medium",
            tone === "amber" && "text-warning",
            tone === "red" && "text-destructive",
            (tone === "green" || tone === "grey") && "max-sm:sr-only",
          )}
        >
          {label}
        </span>
        {detail && (
          <span className="readout inline-flex items-center max-sm:hidden">
            <SeparatorDot className="mr-1.5 ml-0" />
            {detail}
          </span>
        )}
      </span>
    </Link>
  )
}
