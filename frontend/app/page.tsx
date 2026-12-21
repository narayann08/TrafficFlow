"use client"

/**
 * page.tsx (/): the home page, which is also the live view. The city's state in
 * a centred headline, the live map tool framed as a road sign, the visitor's
 * starred junctions, then what TrafficFlow is, the four steps behind it, what the
 * percentages mean, common questions, and a closing sign pointing to the planner.
 * Data: GET /api/traffic/live (useLive); sections fetch the rest themselves.
 */

import { Radio } from "lucide-react"
import { useEffect, useRef } from "react"
import { ClosingCta } from "@/components/home/closing-cta"
import { HomeFaq } from "@/components/home/home-faq"
import { HomeHero } from "@/components/home/home-hero"
import { LevelScale } from "@/components/home/level-scale"
import { LiveStage } from "@/components/home/live-stage"
import { WhatTrafficFlowDoes } from "@/components/home/what-it-does"
import { WhatItIs } from "@/components/home/what-it-is"
import { YourJunctions } from "@/components/home/your-junctions"
import { EmptyCard } from "@/components/states/empty-card"
import { ErrorCard } from "@/components/states/error-card"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toaster"
import { useLive } from "@/hooks/use-api"
import { formatIstTime } from "@/lib/format"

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
    <div aria-busy="true" aria-label="Loading">
      <div className="shell flex flex-col items-center gap-6 pt-12 pb-12 sm:pt-16 lg:pt-20 lg:pb-16">
        <Skeleton className="h-8 w-64 rounded-full" />
        <Skeleton className="h-16 w-full max-w-2xl sm:h-20" />
        <Skeleton className="h-16 w-4/5 max-w-xl sm:h-20" />
        <Skeleton className="h-5 w-full max-w-lg" />
        <div className="flex gap-3 pt-2">
          <Skeleton className="h-11 w-44 rounded-[8px]" />
          <Skeleton className="h-11 w-44 rounded-[8px]" />
        </div>
      </div>
      <div className="stage-width">
        <Skeleton className="h-[640px] w-full rounded-[22px] sm:rounded-[32px]" />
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

  // one gap between every section after the sign, and the same before the footer (its own mt-16 plus pb)
  return (
    <div className="flex flex-col gap-20 lg:gap-28 lg:pb-8">
      <div>
        <HomeHero live={data} />
        <LiveStage live={data} />
      </div>
      <YourJunctions hotspots={data.hotspots} />
      <WhatItIs hotspots={data.hotspots} />
      <WhatTrafficFlowDoes live={data} />
      <LevelScale hotspots={data.hotspots} />
      <HomeFaq />
      <ClosingCta />
    </div>
  )
}
