"use client"

/**
 * hotspots/[id]/page.tsx: the Junction page. On top, the junction's name on a guide
 * sign over a road moving at its live speed (junction-scene.tsx). Below, the live
 * reading against the usual beside a map of the 250 m circle the readings cover,
 * congestion history, the forecast for today and the next 6 days, and the
 * typical-week heatmap.
 */

import { use } from "react"
import Link from "next/link"
import { MapPinOff } from "lucide-react"
import { HistoryPanel } from "@/components/charts/history-panel"
import { PatternPanel } from "@/components/charts/pattern-panel"
import { PageContainer } from "@/components/layout/page-container"
import { ForecastPanel } from "@/components/forecast/forecast-panel"
import { JunctionMap } from "@/components/map/junction-map"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { HotspotLiveCard } from "@/components/traffic/hotspot-live-card"
import { JunctionScene } from "@/components/traffic/junction-scene"
import { Skeleton } from "@/components/ui/skeleton"
import { useHotspot } from "@/hooks/use-api"
import { ApiError } from "@/lib/api"

// Under the scene, at the scene's width, so their edges line up.
const BELOW_SCENE = "stage-width space-y-10 pt-6 pb-8 lg:pt-8"
// The live card and the map share a row; on wide screens the map fills the card's height.
const FIRST_ROW = "grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[420px_minmax(0,1fr)] lg:items-stretch"

export default function JunctionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { data, error, isLoading, mutate } = useHotspot(id)

  if (isLoading && !error) {
    return (
      <>
        <JunctionScene latest={null} />
        <div className={BELOW_SCENE}>
          <div className={FIRST_ROW}>
            <LoadingCard lines={7} />
            <Skeleton className="h-64 w-full rounded-[16px] lg:h-auto" />
          </div>
          <LoadingCard lines={9} />
        </div>
      </>
    )
  }
  if (!data && error instanceof ApiError && error.status === 404) {
    return (
      <PageContainer className="max-w-xl">
        <h1 className="sr-only">Junction not found</h1>
        <EmptyCard icon={MapPinOff} title="Junction not found" message={`No monitored junction has the id "${id}". Pick one from the live map.`}>
          <Link href="/#live-map" className="btn btn-secondary mt-5">
            Back to the live map
          </Link>
        </EmptyCard>
      </PageContainer>
    )
  }
  // a failed refresh keeps the last data on screen (the header chip says Offline)
  if (!data) {
    return (
      <PageContainer className="max-w-xl">
        <h1 className="sr-only">Junction traffic</h1>
        <ErrorCard error={error} onRetry={() => mutate()} />
      </PageContainer>
    )
  }

  const { hotspot, latest } = data
  return (
    <>
      <JunctionScene hotspot={hotspot} latest={latest} />
      <div className={BELOW_SCENE}>
        <div className={FIRST_ROW}>
          <HotspotLiveCard id={hotspot.id} latest={latest} />
          <JunctionMap lat={hotspot.lat} lon={hotspot.lon} level={latest && !latest.is_stale ? latest.level : null} name={hotspot.name} />
        </div>
        <HistoryPanel id={id} />
        <ForecastPanel id={id} />
        <PatternPanel id={id} />
      </div>
    </>
  )
}
