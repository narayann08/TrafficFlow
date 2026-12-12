"use client"

/**
 * hotspots/[id]/page.tsx: the Junction page. "Right now" panel, congestion
 * history, typical-week heatmap, and an honest "collecting data" card where the
 * forecast will go in Phase 6.
 */

import { use } from "react"
import Link from "next/link"
import { ChevronLeft } from "lucide-react"
import { HistoryPanel } from "@/components/charts/history-panel"
import { PatternPanel } from "@/components/charts/pattern-panel"
import { CollectingDataCard } from "@/components/states/collecting-data-card"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { HotspotLiveCard } from "@/components/traffic/hotspot-live-card"
import { useHotspot } from "@/hooks/use-api"
import { ApiError } from "@/lib/api"

const backLink = (
  <Link
    href="/"
    className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
  >
    <ChevronLeft className="size-4" aria-hidden />
    Live map
  </Link>
)

export default function JunctionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { data, error, isLoading, mutate } = useHotspot(id)

  if (isLoading) return <LoadingCard lines={4} />
  if (error instanceof ApiError && error.status === 404) {
    return (
      <div className="space-y-4">
        {backLink}
        <EmptyCard title="Junction not found" message={`No monitored junction has the id "${id}". Pick one from the live map.`} />
      </div>
    )
  }
  if (error || !data) return <ErrorCard error={error} onRetry={() => mutate()} />

  const { hotspot, latest } = data
  return (
    <div className="space-y-8">
      <div className="space-y-3">
        {backLink}
        <h1 className="text-4xl font-extrabold leading-[1.05] tracking-[-0.035em] text-balance sm:text-6xl">
          {hotspot.name}
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          <strong className="font-semibold text-foreground">{hotspot.area}.</strong> {hotspot.road}
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-5">
          <HotspotLiveCard latest={latest} />
          <CollectingDataCard />
        </div>
        <HistoryPanel id={id} />
      </div>
      <PatternPanel id={id} />
    </div>
  )
}
