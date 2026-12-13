"use client"

/**
 * page.tsx (/): the Live page. A headline beside the live city summary, then the
 * framed map with the ranked junction list and a search box for both, what the levels mean, and
 * a road sign listing every junction. All data comes from GET /api/traffic/live via useLive().
 */

import { useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import { JunctionSign } from "@/components/home/junction-sign"
import { LevelScale } from "@/components/home/level-scale"
import { PageContainer } from "@/components/layout/page-container"
import { TrafficMap } from "@/components/map/traffic-map"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { LoadingCard } from "@/components/states/loading-card"
import { HotspotList } from "@/components/traffic/hotspot-list"
import { JunctionSearch } from "@/components/traffic/junction-search"
import { LiveHero } from "@/components/traffic/live-hero"
import { useLive } from "@/hooks/use-api"
import { useStarred } from "@/hooks/use-starred"
import { matchesSearch } from "@/lib/search"
import type { LiveHotspot, LiveResponse } from "@/lib/types"
import { cn } from "@/lib/utils"

function LiveBoard({ live }: { live: LiveResponse }) {
  const router = useRouter()
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const { starredIds } = useStarred()
  // starred junctions first; both groups keep the API's slowest-first order
  const matches = useMemo(() => {
    const found = live.hotspots.filter((hotspot) => matchesSearch(hotspot, query))
    const isStarred = (hotspot: LiveHotspot) => starredIds.includes(hotspot.id)
    return [...found.filter(isStarred), ...found.filter((hotspot) => !isStarred(hotspot))]
  }, [live.hotspots, query, starredIds])

  function openFirstMatch() {
    if (matches.length > 0) router.push(`/hotspots/${matches[0].id}`)
  }

  return (
    <section id="live-map" className="mx-auto max-w-7xl scroll-mt-28 px-4 pb-16 sm:px-6 md:scroll-mt-20 lg:pb-24">
      <h2 className="display text-4xl sm:text-5xl">Every junction, on one screen</h2>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
        The list is ordered slowest first. Point at a row to find it on the map, or open it to see its day and its
        typical week. Star the ones you use to keep them at the top of the list.
      </p>
      <JunctionSearch
        query={query}
        onQueryChange={setQuery}
        onOpenFirst={openFirstMatch}
        matchCount={matches.length}
        totalCount={live.hotspots.length}
      />
      <div className="mt-4 rounded-[28px] border border-border bg-secondary p-2 sm:p-3">
        <div className="panel grid overflow-hidden lg:h-[600px] lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="h-[340px] lg:h-full">
            <TrafficMap hotspots={matches} focusedId={focusedId} onFocusChange={setFocusedId} />
          </div>
          {/* on phones, search results go above the map: the keyboard would cover them below it */}
          <div
            className={cn(
              "border-border lg:order-none lg:min-h-0 lg:border-y-0 lg:border-l lg:[&>section]:h-full",
              query.trim() ? "order-first border-b" : "border-t",
            )}
          >
            <HotspotList
              hotspots={live.hotspots}
              matches={matches}
              focusedId={focusedId}
              onFocusChange={setFocusedId}
            />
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
