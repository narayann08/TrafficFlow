"use client"

/**
 * hotspots/[id]/page.tsx: the Junction page. Where it is (a small map with the
 * 250 m circle the readings cover), the live reading against the usual,
 * congestion history, the forecast for today and the next 6 days, and the typical-week heatmap.
 */

import { SeparatorDot } from "@/components/ui/separator-dot"
import { use } from "react"
import Link from "next/link"
import { ChevronRight, MapPinOff } from "lucide-react"
import { HistoryPanel } from "@/components/charts/history-panel"
import { PatternPanel } from "@/components/charts/pattern-panel"
import { PageContainer } from "@/components/layout/page-container"
import { ForecastPanel } from "@/components/forecast/forecast-panel"
import { JunctionMap } from "@/components/map/junction-map"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { HotspotLiveCard } from "@/components/traffic/hotspot-live-card"
import { StarButton } from "@/components/traffic/star-button"
import { Skeleton } from "@/components/ui/skeleton"
import { useHotspot } from "@/hooks/use-api"
import { ApiError } from "@/lib/api"

function Breadcrumb({ name }: { name?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
      <Link href="/#live-map" className="transition-colors hover:text-foreground">
        Live map
      </Link>
      <ChevronRight className="size-3.5" strokeWidth={1.75} aria-hidden />
      <span className="truncate text-soft" aria-current="page">
        {name ?? "Junction"}
      </span>
    </nav>
  )
}

export default function JunctionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { data, error, isLoading, mutate } = useHotspot(id)

  if (isLoading) {
    return (
      <PageContainer className="space-y-10">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-end">
          <div className="space-y-5">
            <Skeleton className="h-3.5 w-40" />
            <div className="space-y-3">
              <Skeleton className="h-12 w-full max-w-md" />
              <Skeleton className="h-4 w-56" />
            </div>
          </div>
          <Skeleton className="h-60 w-full rounded-[16px]" />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
          <LoadingCard lines={7} />
          <LoadingCard lines={9} />
        </div>
      </PageContainer>
    )
  }
  if (error instanceof ApiError && error.status === 404) {
    return (
      <PageContainer className="max-w-xl space-y-6">
        <Breadcrumb />
        <EmptyCard icon={MapPinOff} title="Junction not found" message={`No monitored junction has the id "${id}". Pick one from the live map.`}>
          <Link href="/#live-map" className="btn btn-secondary mt-5">
            Back to the live map
          </Link>
        </EmptyCard>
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
    <PageContainer className="space-y-10">
      <div className="animate-rise grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-end">
        <div className="space-y-5">
          <Breadcrumb name={hotspot.name} />
          <div>
            <div className="flex items-start gap-2 sm:gap-3">
              <h1 className="display min-w-0 text-[36px] text-balance sm:text-[48px]">{hotspot.name}</h1>
              {/* the star sits on the title's first line: 40 px button against a ~40/50 px line */}
              <StarButton id={hotspot.id} name={hotspot.name} className="mt-0.5 sm:mt-1.5" />
            </div>
            <p className="mt-3 text-[15px] text-soft">
              {hotspot.area}
              <SeparatorDot />
              <span className="text-muted-foreground">main roads within 250&nbsp;m</span>
            </p>
          </div>
        </div>
        <JunctionMap lat={hotspot.lat} lon={hotspot.lon} level={latest && !latest.is_stale ? latest.level : null} name={hotspot.name} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-stretch">
        <HotspotLiveCard id={hotspot.id} latest={latest} />
        <HistoryPanel id={id} />
      </div>
      <ForecastPanel id={id} />
      <PatternPanel id={id} />
    </PageContainer>
  )
}
