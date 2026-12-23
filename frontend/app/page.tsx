"use client"

/**
 * page.tsx (/): the home page, which is also the live view. The visitor's starred
 * junctions, when there are any; then Ahmedabad drawn at this hour, with the city's
 * state as the headline and the live map tool standing in the scene; what TrafficFlow
 * is, the four steps behind it, what the percentages mean, common questions, and a
 * closing sign pointing to the planner.
 * Data: GET /api/traffic/live (useLive); sections fetch the rest themselves.
 */

import { Radio } from "lucide-react"
import { useEffect, useRef } from "react"
import { ClosingCta } from "@/components/home/closing-cta"
import { HomeFaq } from "@/components/home/home-faq"
import { HomeHero } from "@/components/home/home-hero"
import { LevelScale } from "@/components/home/level-scale"
import { WhatTrafficFlowDoes } from "@/components/home/what-it-does"
import { WhatItIs } from "@/components/home/what-it-is"
import { YourJunctions } from "@/components/home/your-junctions"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { SlowLoadNote } from "@/components/states/loading-card"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toaster"
import { useLive } from "@/hooks/use-api"
import { useJumpToPart } from "@/hooks/use-jump-to-part"
import { formatIstTime } from "@/lib/format"

/**
 * Says so when a new half-hour reading arrives while the page is open. It watches the
 * slot, not the time taken: junctions are saved seconds apart, which would say it twice.
 */
function useNewReadingToast(updatedAt: string | null | undefined, fetchedAt: string | null | undefined) {
  const previous = useRef(updatedAt)
  useEffect(() => {
    if (updatedAt && fetchedAt && previous.current && updatedAt !== previous.current) {
      toast({ title: `New ${formatIstTime(fetchedAt)} reading`, description: "The map, list and figures now show it" })
    }
    previous.current = updatedAt
  }, [updatedAt, fetchedAt])
}

/** The hero's shape while the first reading loads: the scene's outline with the headline's lines. */
function LoadingLive() {
  return (
    <div className="stage-width pt-2 sm:pt-3" aria-busy="true" aria-label="Loading">
      <div className="flex h-[720px] flex-col items-center gap-6 rounded-[22px] bg-muted px-4 pt-12 sm:rounded-[32px] sm:pt-16 lg:pt-20">
        <Skeleton className="h-16 w-full max-w-2xl bg-background sm:h-20" />
        <Skeleton className="h-16 w-4/5 max-w-xl bg-background sm:h-20" />
        <Skeleton className="h-5 w-full max-w-lg bg-background" />
        <div className="flex gap-3 pt-2">
          <Skeleton className="h-11 w-44 rounded-[8px] bg-background" />
          <Skeleton className="h-11 w-44 rounded-[8px] bg-background" />
        </div>
        <SlowLoadNote className="text-center" />
      </div>
    </div>
  )
}

export default function LivePage() {
  const { data, error, isLoading, mutate } = useLive()
  useNewReadingToast(data?.updated_at, data?.fetched_at)
  useJumpToPart(data !== undefined)

  if (isLoading && !error) return <LoadingLive />
  // a failed refresh keeps the last reading on screen (the header chip says Offline)
  if (!data) {
    return (
      <div className="shell max-w-xl pt-16">
        <h1 className="sr-only">Live traffic in Ahmedabad</h1>
        <ErrorCard error={error} onRetry={() => mutate()} />
      </div>
    )
  }
  if (data.hotspots.length === 0) {
    return (
      <div className="shell max-w-xl pt-16">
        <h1 className="sr-only">Live traffic in Ahmedabad</h1>
        <EmptyCard icon={Radio} title="No readings yet" message="Traffic readings are saved every 30 minutes. The map fills in after the first one." />
      </div>
    )
  }

  // one gap between every section after the hero, and the same before the footer (its own mt-16 plus pb)
  return (
    <div className="flex flex-col gap-20 lg:gap-28 lg:pb-8">
      {/* starred junctions come first: they are what a returning visitor opened the page for */}
      <div className="flex flex-col gap-6 sm:gap-8">
        <YourJunctions hotspots={data.hotspots} />
        <HomeHero live={data} />
      </div>
      <WhatItIs hotspots={data.hotspots} />
      <WhatTrafficFlowDoes live={data} />
      <LevelScale hotspots={data.hotspots} />
      <HomeFaq />
      <ClosingCta />
    </div>
  )
}
