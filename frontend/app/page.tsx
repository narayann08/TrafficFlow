"use client"

/**
 * page.tsx (/): the Live page. A headline beside the live city card, the
 * visitor's starred junctions, the map with the junction list (slowest first or
 * A to Z) and a search box for both, and what the percentages mean.
 * Data: GET /api/traffic/live (useLive) and GET /api/traffic/city/day (useCityDay).
 */

import { Radio } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { ClosingCta } from "@/components/home/closing-cta"
import { HomeFaq } from "@/components/home/home-faq"
import { LevelScale } from "@/components/home/level-scale"
import { WhatTrafficFlowDoes } from "@/components/home/what-it-does"
import { YourJunctions } from "@/components/home/your-junctions"
import { TrafficMap } from "@/components/map/traffic-map"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { HotspotList, type ListOrder } from "@/components/traffic/hotspot-list"
import { JunctionSearch } from "@/components/traffic/junction-search"
import { LiveHero } from "@/components/traffic/live-hero"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toaster"
import { useLive } from "@/hooks/use-api"
import { useStarred } from "@/hooks/use-starred"
import { formatIstTime } from "@/lib/format"
import { matchesSearch } from "@/lib/search"
import type { LiveHotspot, LiveResponse } from "@/lib/types"
import { cn } from "@/lib/utils"

function LiveBoard({ live }: { live: LiveResponse }) {
  const router = useRouter()
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [order, setOrder] = useState<ListOrder>("slowest")
  const { starredIds } = useStarred()
  // starred junctions first; both groups keep the chosen order (the API sends slowest first)
  const matches = useMemo(() => {
    const found = live.hotspots.filter((hotspot) => matchesSearch(hotspot, query))
    if (order === "az") found.sort((a, b) => a.name.localeCompare(b.name))
    const isStarred = (hotspot: LiveHotspot) => starredIds.includes(hotspot.id)
    return [...found.filter(isStarred), ...found.filter((hotspot) => !isStarred(hotspot))]
  }, [live.hotspots, query, starredIds, order])

  function openFirstMatch() {
    if (matches.length > 0) router.push(`/hotspots/${matches[0].id}`)
  }

  return (
    <section id="live-map" className="shell scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <h2 className="display text-[28px] sm:text-[36px]">Live map</h2>
          <p className="mt-2 max-w-xl text-[15px] leading-6 text-soft">
            All {live.hotspots.length} junctions, slowest first or A to Z. Point at one to find it on the map and see how it compares with its
            usual. Star the ones you pass to keep them at the top.
          </p>
        </div>
        <JunctionSearch
          query={query}
          onQueryChange={setQuery}
          onOpenFirst={openFirstMatch}
          matchCount={matches.length}
          totalCount={live.hotspots.length}
        />
      </div>
      <div className="panel mt-6 grid overflow-hidden lg:h-[640px] lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="h-[360px] lg:h-full">
          <TrafficMap hotspots={matches} focusedId={focusedId} onFocusChange={setFocusedId} />
        </div>
        {/* on phones, search results go above the map: the keyboard would cover them below it */}
        <div
          className={cn(
            "flex min-h-0 flex-col lg:order-none lg:max-h-none lg:border-t-0 lg:border-b-0 lg:border-l [&>section]:min-h-0 [&>section]:flex-1",
            query.trim() ? "order-first border-b" : "border-t",
          )}
        >
          <HotspotList
            hotspots={live.hotspots}
            matches={matches}
            order={order}
            onOrderChange={setOrder}
            isSearching={query.trim() !== ""}
            focusedId={focusedId} onFocusChange={setFocusedId} />
        </div>
      </div>
    </section>
  )
}

/** Says so when a new half-hour reading arrives while the page is open. */
function useNewReadingToast(updatedAt: string | null | undefined) {
  const previous = useRef(updatedAt)
  useEffect(() => {
    if (updatedAt && previous.current && updatedAt !== previous.current) {
      toast({ title: `New ${formatIstTime(updatedAt)} reading`, description: "The map, list and figures now show it" })
    }
    previous.current = updatedAt
  }, [updatedAt])
}

function LoadingLive() {
  return (
    <div className="hero-stage border-b border-border" aria-busy="true" aria-label="Loading">
      <div className="shell grid items-center gap-10 py-10 sm:py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-16 lg:py-16">
        <div className="space-y-5">
          <Skeleton className="h-8 w-56 rounded-full" />
          <Skeleton className="h-14 w-full max-w-md" />
          <Skeleton className="h-14 w-3/4 max-w-sm" />
          <Skeleton className="h-4 w-full max-w-lg" />
          <Skeleton className="h-4 w-2/3 max-w-md" />
          <div className="flex gap-3 pt-2">
            <Skeleton className="h-11 w-40 rounded-[8px]" />
            <Skeleton className="h-11 w-44 rounded-[8px]" />
          </div>
        </div>
        <Skeleton className="h-[520px] w-full rounded-[16px]" />
      </div>
    </div>
  )
}

export default function LivePage() {
  const { data, error, isLoading, mutate } = useLive()
  useNewReadingToast(data?.updated_at)

  if (isLoading) return <LoadingLive />
  if (error || !data) {
    return (
      <div className="shell max-w-xl pt-16">
        <ErrorCard error={error} onRetry={() => mutate()} />
      </div>
    )
  }
  if (data.hotspots.length === 0) {
    return (
      <div className="shell max-w-xl pt-16">
        <EmptyCard icon={Radio} title="No readings yet" message="Traffic readings are saved every 30 minutes. The map fills in after the first one." />
      </div>
    )
  }

  // one gap between every section, and the same before the footer (its own mt-16 plus pb)
  return (
    <div className="flex flex-col gap-16 lg:gap-24 lg:pb-8">
      <LiveHero live={data} />
      <YourJunctions hotspots={data.hotspots} />
      <LiveBoard live={data} />
      <WhatTrafficFlowDoes live={data} />
      <LevelScale hotspots={data.hotspots} />
      <HomeFaq />
      <ClosingCta />
    </div>
  )
}
