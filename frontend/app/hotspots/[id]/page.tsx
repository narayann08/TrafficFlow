"use client"

/**
 * hotspots/[id]/page.tsx: the Junction page. Speed gauge, congestion history,
 * typical-week heatmap, and an honest "collecting data" card where the
 * forecast will go in Phase 6.
 */

import { use } from "react"
import Link from "next/link"
import { ChevronLeft } from "lucide-react"
import { HistoryPanel } from "@/components/charts/history-panel"
import { PatternPanel } from "@/components/charts/pattern-panel"
import { PageContainer } from "@/components/layout/page-container"
import { CollectingDataCard } from "@/components/states/collecting-data-card"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { HotspotLiveCard } from "@/components/traffic/hotspot-live-card"
import { StarButton } from "@/components/traffic/star-button"
import { useHotspot } from "@/hooks/use-api"
import { ApiError } from "@/lib/api"

const backLink = (
  <Link href="/" className="inline-flex items-center gap-1 rounded-[10px] border border-border bg-card px-3.5 py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground">
    <ChevronLeft className="size-4" aria-hidden />
    Live map
  </Link>
)

export default function JunctionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { data, error, isLoading, mutate } = useHotspot(id)

  if (isLoading) {
    return (
      <PageContainer className="grid gap-5 lg:grid-cols-[380px_1fr]">
        <LoadingCard lines={6} />
        <LoadingCard lines={8} />
      </PageContainer>
    )
  }
  if (error instanceof ApiError && error.status === 404) {
    return (
      <PageContainer className="max-w-xl space-y-4">
        {backLink}
        <EmptyCard title="Junction not found" message={`No monitored junction has the id "${id}". Pick one from the live map.`} />
      </PageContainer>
    )
  }
  if (error || !data) {
    return (
      <PageContainer className="max-w-xl">
        <ErrorCard error={error} onRetry={() => mutate()} />
      </PageContainer>
    )
  }

  const { hotspot, latest } = data
  return (
    <PageContainer className="space-y-8">
      <div className="space-y-5 border-b border-border pb-8">
        <div className="flex items-center justify-between gap-3">
          {backLink}
          <StarButton id={hotspot.id} name={hotspot.name} className="border border-border bg-card" />
        </div>
        <h1 className="display text-[40px] text-balance sm:text-6xl">{hotspot.name}</h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          <span className="text-foreground">{hotspot.area}.</span> Main roads within 250 m of the junction.
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start">
        <div className="space-y-5">
          <HotspotLiveCard latest={latest} />
          <CollectingDataCard />
        </div>
        <HistoryPanel id={id} />
      </div>
      <PatternPanel id={id} />
    </PageContainer>
  )
}
