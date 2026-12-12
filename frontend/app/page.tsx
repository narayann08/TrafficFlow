"use client"

/**
 * page.tsx (/): the Live page. Only arranges components; all data comes from
 * GET /api/traffic/live via useLive() (refreshed every minute).
 */

import { TrafficMap } from "@/components/map/traffic-map"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { CitySummary } from "@/components/traffic/city-summary"
import { HotspotList } from "@/components/traffic/hotspot-list"
import { useLive } from "@/hooks/use-api"

export default function LivePage() {
  const { data, error, isLoading, mutate } = useLive()

  if (isLoading) {
    return (
      <div className="space-y-8">
        <LoadingCard lines={2} />
        <LoadingCard className="h-[480px]" lines={6} />
      </div>
    )
  }
  if (error || !data) return <ErrorCard error={error} onRetry={() => mutate()} />
  if (data.hotspots.length === 0) {
    return (
      <EmptyCard
        title="No readings yet"
        message="Traffic readings are saved every 30 minutes. The map fills in after the first one."
      />
    )
  }

  return (
    <div className="space-y-8 lg:space-y-10">
      <CitySummary live={data} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        <TrafficMap hotspots={data.hotspots} />
        <div className="lg:max-h-[482px] lg:overflow-y-auto lg:rounded-xl">
          <HotspotList hotspots={data.hotspots} />
        </div>
      </div>
    </div>
  )
}
