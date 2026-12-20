"use client"

/**
 * about-facts.tsx: three live figures for the About page: how many junctions are
 * read, how many days of readings exist, and the time of the latest reading.
 * Data: GET /api/traffic/live and GET /api/model (days_collected).
 */

import { Skeleton } from "@/components/ui/skeleton"
import { useLive, useModel } from "@/hooks/use-api"
import { formatIstDay, formatIstTime } from "@/lib/format"

function Fact({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="bg-card p-5">
      <div className="figure text-[28px]">{value ?? <Skeleton className="h-7 w-16" />}</div>
      <p className="mt-2 text-[13px] text-muted-foreground">{label}</p>
    </div>
  )
}

export function AboutFacts() {
  const live = useLive()
  const model = useModel()
  const updated = live.data?.updated_at

  return (
    <div className="panel grid gap-px overflow-hidden bg-border sm:grid-cols-3">
      <Fact value={live.data?.hotspots.length} label="Junctions read every 30 minutes" />
      <Fact value={model.data?.days_collected} label="Days of readings collected" />
      <Fact value={updated ? formatIstTime(updated) : undefined} label={updated ? `Latest reading, ${formatIstDay(updated)}` : "Latest reading"} />
    </div>
  )
}
