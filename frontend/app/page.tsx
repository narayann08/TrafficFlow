"use client"

/**
 * page.tsx (/): the Live page. A headline beside the live city summary, then the
 * framed map with the ranked junction list, what the levels mean, and
 * a road sign listing every junction. All data comes from GET /api/traffic/live via useLive().
 */

import { useState } from "react"
import { JunctionSign } from "@/components/home/junction-sign"
import { LevelScale } from "@/components/home/level-scale"
import { PageContainer } from "@/components/layout/page-container"
import { TrafficMap } from "@/components/map/traffic-map"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { HotspotList } from "@/components/traffic/hotspot-list"
import { LiveHero } from "@/components/traffic/live-hero"
import { useLive } from "@/hooks/use-api"
import type { LiveResponse } from "@/lib/types"

function LiveBoard({ live }: { live: LiveResponse }) {
  const [focusedId, setFocusedId] = useState<string | null>(null)
  return (
    <section id="live-map" className="mx-auto max-w-7xl scroll-mt-28 px-4 pb-16 sm:px-6 md:scroll-mt-20 lg:pb-24">
      <h2 className="display text-4xl sm:text-5xl">Every junction, on one screen</h2>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
        The list is ordered slowest first. Point at a row to find it on the map, or open it to see its day and its
        typical week.
      </p>
      <div className="mt-8 rounded-[28px] border border-border bg-secondary p-2 sm:p-3">
        <div className="panel grid overflow-hidden lg:h-[600px] lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="h-[340px] lg:h-full">
            <TrafficMap hotspots={live.hotspots} focusedId={focusedId} onFocusChange={setFocusedId} />
          </div>
          <div className="border-t border-border lg:min-h-0 lg:border-l lg:border-t-0 lg:[&>section]:h-full">
            <HotspotList hotspots={live.hotspots} focusedId={focusedId} onFocusChange={setFocusedId} />
          </div>
        </div>
      </div>
    </section>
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
      <LevelScale hotspots={data.hotspots} />
      <JunctionSign hotspots={data.hotspots} />
    </>
  )
}
