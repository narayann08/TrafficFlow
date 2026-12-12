"use client"

/**
 * hotspots/[id]/page.tsx: the Junction page. Live card, congestion history,
 * typical-week heatmap, and an honest "collecting data" card where the
 * forecast will go in Phase 6.
 */

import { use } from "react"
import Link from "next/link"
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
  <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
    ← Live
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
        <EmptyCard title="Junction not found" message={`We don't monitor a junction with the id "${id}".`} />
      </div>
    )
  }
  if (error || !data) return <ErrorCard error={error} onRetry={() => mutate()} />

  const { hotspot, latest } = data
  return (
    <div className="space-y-4">
      <div>
        {backLink}
        <h1 className="font-display text-4xl tracking-wide sm:text-5xl">{hotspot.name}</h1>
        <p className="text-sm text-muted-foreground">
          {hotspot.area} · {hotspot.road}
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-4">
          <HotspotLiveCard latest={latest} />
          <CollectingDataCard />
        </div>
        <HistoryPanel id={id} />
      </div>
      <PatternPanel id={id} />
    </div>
  )
}
