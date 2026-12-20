"use client"

/**
 * page.tsx (/): the Live page. A headline beside the live city board, then the
 * map with the ranked junction list and a search box for both, what the levels
 * mean, and every junction A to Z. All data comes from GET /api/traffic/live via useLive().
 */

import { Radio } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { JunctionIndex } from "@/components/home/junction-index"
import { LevelScale } from "@/components/home/level-scale"
import { TrafficMap } from "@/components/map/traffic-map"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { HotspotList } from "@/components/traffic/hotspot-list"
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
    <section id="live-map" className="shell scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <h2 className="display text-[28px] sm:text-[36px]">Every junction, slowest first</h2>
          <p className="mt-2 max-w-xl text-[15px] leading-6 text-soft">
            Point at a row to find it on the map and compare it with its usual. Star the ones you use to keep them on top.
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
            "flex max-h-[560px] min-h-0 flex-col lg:order-none lg:max-h-none lg:border-t-0 lg:border-b-0 lg:border-l [&>section]:min-h-0 [&>section]:flex-1",
            query.trim() ? "order-first border-b" : "border-t",
          )}
        >
          <HotspotList hotspots={live.hotspots} matches={matches} focusedId={focusedId} onFocusChange={setFocusedId} />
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
      toast({ title: `New readings for ${formatIstTime(updatedAt)} IST`, description: "The map, list and figures are up to date" })
    }
    previous.current = updatedAt
  }, [updatedAt])
}

function LoadingLive() {
  return (
    <div className="shell grid items-center gap-10 pt-10 pb-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-16 lg:pt-20" aria-busy="true" aria-label="Loading">
      <div className="space-y-5">
        <Skeleton className="h-3 w-48" />
        <Skeleton className="h-14 w-full max-w-md" />
        <Skeleton className="h-14 w-3/4 max-w-sm" />
        <Skeleton className="h-4 w-full max-w-lg" />
        <Skeleton className="h-4 w-2/3 max-w-md" />
      </div>
      <Skeleton className="h-[520px] w-full rounded-[16px]" />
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

  return (
    <>
      <LiveHero live={data} />
      <LiveBoard live={data} />
      <LevelScale hotspots={data.hotspots} />
      <JunctionIndex hotspots={data.hotspots} />
    </>
  )
}
