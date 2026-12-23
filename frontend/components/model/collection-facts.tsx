"use client"

/**
 * collection-facts.tsx: one live sentence for How it works: how many junctions are
 * read, how many days of readings exist, and the time of the latest reading.
 * Data: GET /api/traffic/live and GET /api/model (days_collected).
 */

import { useLive, useModel } from "@/hooks/use-api"
import { formatIstDay, formatIstTime } from "@/lib/format"

/** A figure inside the sentence, or a short placeholder while it loads. */
function Figure({ children, failed }: { children: React.ReactNode | undefined; failed?: boolean }) {
  if (children === undefined) {
    if (failed) return <span className="text-muted-foreground">–</span>
    // a span, not <Skeleton /> (a div), because this sits inside a paragraph
    return <span className="inline-block h-4 w-10 animate-pulse rounded-[6px] bg-muted align-middle motion-reduce:animate-none" />
  }
  return <span className="readout font-semibold text-foreground">{children}</span>
}

export function CollectionFacts() {
  const live = useLive()
  const model = useModel()
  const updated = live.data?.fetched_at
  const days = model.data?.days_collected

  if (live.error && !live.data && model.error && !model.data) {
    return (
      <p className="max-w-2xl text-[17px] leading-8 text-soft">
        TrafficFlow reads Ahmedabad&apos;s monitored junctions every 30&nbsp;minutes. Live collection counts are temporarily unavailable.
      </p>
    )
  }

  return (
    <p className="max-w-2xl text-[17px] leading-8 text-soft">
      So far TrafficFlow reads <Figure failed={!!live.error}>{live.data?.hotspots.length}</Figure> junctions every 30&nbsp;minutes
      {days === undefined && model.error ? null : (
        <>
          {" "}
          and has collected <Figure>{days === undefined ? undefined : `${days} full ${days === 1 ? "day" : "days"}`}</Figure> of readings
        </>
      )}
      .
      {updated ? (
        <>
          {" "}
          The latest is from <Figure>{formatIstTime(updated)}</Figure>, {formatIstDay(updated)}.
        </>
      ) : live.isLoading ? (
        <>
          {" "}
          The latest is from <Figure>{undefined}</Figure>.
        </>
      ) : null}
    </p>
  )
}
