"use client"

/**
 * page.tsx (/): the Live page. A serif headline about the city, then a framed
 * "live board" on a soft glow: the map beside the ranked junction list, with
 * city tiles underneath. All data comes from GET /api/traffic/live via useLive().
 */

import { useState } from "react"
import { PageContainer } from "@/components/layout/page-container"
import { TrafficMap } from "@/components/map/traffic-map"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { CitySummary } from "@/components/traffic/city-summary"
import { HotspotList } from "@/components/traffic/hotspot-list"
import { LiveHero } from "@/components/traffic/live-hero"
import { useLive } from "@/hooks/use-api"
import type { LiveResponse } from "@/lib/types"

function LiveBoard({ live }: { live: LiveResponse }) {
  const [focusedId, setFocusedId] = useState<string | null>(null)
  return (
    <div className="glow-stage px-3 pb-10 pt-3 sm:px-6 sm:pb-16 lg:px-10">
      <div className="mx-auto max-w-[1280px] space-y-3">
        <section id="live-map" className="panel scroll-mt-28 overflow-hidden shadow-[0_30px_80px_-30px_rgb(60_40_160_/_0.45)]">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h2 className="font-medium">Live map</h2>
            <span className="text-xs text-muted-foreground">Hover a junction to find it on the map</span>
          </div>
          <div className="grid lg:h-[580px] lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="h-[340px] lg:h-full">
              <TrafficMap hotspots={live.hotspots} focusedId={focusedId} onFocusChange={setFocusedId} />
            </div>
            <div className="border-t border-border lg:min-h-0 lg:border-l lg:border-t-0 lg:[&>section]:h-full">
              <HotspotList hotspots={live.hotspots} focusedId={focusedId} onFocusChange={setFocusedId} />
            </div>
          </div>
        </section>
        <CitySummary live={live} />
      </div>
    </div>
  )
}

export default function LivePage() {
  const { data, error, isLoading, mutate } = useLive()

  if (isLoading) {
    return (
      <PageContainer className="space-y-5">
        <LoadingCard lines={3} className="mx-auto max-w-2xl" />
        <LoadingCard lines={8} />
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
  if (data.hotspots.length === 0) {
    return (
      <PageContainer className="max-w-xl">
        <EmptyCard title="No readings yet" message="Traffic readings are saved every 30 minutes. The map fills in after the first one." />
      </PageContainer>
    )
  }

  return (
    <>
      <LiveHero live={data} />
      <LiveBoard live={data} />
    </>
  )
}
