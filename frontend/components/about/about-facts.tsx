"use client"

/**
 * about-facts.tsx: one live sentence for the About page: how many junctions are
 * read, how many days of readings exist, and the time of the latest reading.
 * Data: GET /api/traffic/live and GET /api/model (days_collected).
 */

import { useLive, useModel } from "@/hooks/use-api"
import { formatIstDay, formatIstTime } from "@/lib/format"

/** A figure inside the sentence, or a short placeholder while it loads. */
function Figure({ children }: { children: React.ReactNode | undefined }) {
  // a span, not <Skeleton /> (a div), because this sits inside a paragraph
  if (children === undefined) return <span className="inline-block h-4 w-10 animate-pulse rounded-[6px] bg-muted align-middle motion-reduce:animate-none" />
  return <span className="readout font-semibold text-foreground">{children}</span>
}

export function AboutFacts() {
  const live = useLive()
  const model = useModel()
  const updated = live.data?.updated_at
  const days = model.data?.days_collected

  return (
    <p className="max-w-2xl text-[17px] leading-8 text-soft text-pretty">
      So far TrafficFlow reads <Figure>{live.data?.hotspots.length}</Figure> junctions every 30&nbsp;minutes and has collected{" "}
      <Figure>{days === undefined ? undefined : `${days} ${days === 1 ? "day" : "days"}`}</Figure> of readings. The latest is from{" "}
      <Figure>{updated ? formatIstTime(updated).replace(" ", "\u00a0") : undefined}</Figure>
      {updated ? `, ${formatIstDay(updated)}` : ""}.
    </p>
  )
}
