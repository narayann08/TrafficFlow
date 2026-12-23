"use client"

/**
 * junction-scene.tsx: the top of the junction page, drawn in the same Ahmedabad
 * scene as the home page (components/home/city-scene.tsx). The sky is the sky at
 * this hour; the junction's name stands on a guide sign on two posts with its live
 * level on the sign's lower panel, and the road under it carries traffic as fast as
 * this junction right now. Without a fresh reading the traffic stands still.
 */

import Link from "next/link"
import { useRef } from "react"
import { ChevronRight, TriangleAlert } from "lucide-react"
import { phaseAt, Road, sceneStyle, SkyDecor, Skyline } from "@/components/home/city-scene"
import { StarButton } from "@/components/traffic/star-button"
import { Lamp } from "@/components/ui/lamp"
import { useNowIst } from "@/hooks/use-now-ist"
import { useOnScreen } from "@/hooks/use-on-screen"
import { formatIstTime, formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { Hotspot, LatestReading } from "@/lib/types"
import { cn } from "@/lib/utils"

function Breadcrumb({ name }: { name?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] text-[var(--scene-ink-soft)]">
      <Link href="/#live-map" className="transition-colors hover:text-[var(--scene-ink)]">
        Live map
      </Link>
      <ChevronRight className="size-3.5" strokeWidth={1.75} aria-hidden />
      <span className="truncate" aria-current="page">
        {name ?? "Junction"}
      </span>
    </nav>
  )
}

/** The sign's lower panel: the level and the reading it comes from. */
function SignReading({ latest }: { latest: LatestReading | null }) {
  if (!latest) {
    return <p className="text-white/85">No readings for this junction yet</p>
  }
  if (latest.is_stale) {
    return (
      <p className="flex items-center gap-2 text-white/90">
        <TriangleAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        Delayed: the newest reading is from {formatIstTime(latest.fetched_at)}
      </p>
    )
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
      <p className="flex items-center gap-2.5 font-semibold">
        <Lamp level={latest.level} className="size-3 ring-2 ring-white/90" />
        <span>
          {LEVELS[latest.level].label}, {formatPercent(latest.congestion_ratio)} of empty-road speed
        </span>
      </p>
      <p className="text-white/75">{formatIstTime(latest.fetched_at)} reading</p>
    </div>
  )
}

/** One line of the sign before its text is known. */
function SignBlank({ className }: { className: string }) {
  return <span className={cn("inline-block h-[0.7em] rounded-[6px] bg-white/15", className)} />
}

/** `hotspot` is undefined while the junction loads: the sign stands with its panels blank. */
export function JunctionScene({ hotspot, latest }: { hotspot?: Hotspot; latest: LatestReading | null }) {
  const phase = phaseAt(useNowIst())
  const roadRef = useRef<HTMLDivElement>(null)
  const roadOnScreen = useOnScreen(roadRef)
  const fresh = latest && !latest.is_stale ? latest : null

  return (
    <section className="stage-width pt-2 sm:pt-3" aria-labelledby="junction-heading">
      <div className="scene" data-phase={phase} style={sceneStyle(phase)}>
        <div className="scene-sky relative">
          <SkyDecor phase={phase} size="banner" />
          <Skyline level={fresh?.level} night={phase === "night"} className="absolute inset-x-0 bottom-0 h-[96px] w-full sm:h-[140px]" />

          <div className="relative z-10 px-3 pt-4 sm:px-8 sm:pt-6">
            <div className="px-2 sm:px-0">
              <Breadcrumb name={hotspot?.name} />
            </div>

            <div className="sign mx-auto mt-6 max-w-[860px] px-6 pt-7 pb-6 sm:mt-8 sm:px-12 sm:pt-10 sm:pb-9">
              {hotspot ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <h1 id="junction-heading" className="display min-w-0 text-[32px] text-balance text-white sm:text-[48px] lg:text-[56px]">
                      {hotspot.name}
                    </h1>
                    {/* the star sits on the name's first line */}
                    <StarButton id={hotspot.id} name={hotspot.name} onSign className="-mr-2 sm:mt-1 sm:-mr-3" />
                  </div>
                  {/* the name again in Gujarati, as on the city's own signs; Overpass has no Gujarati letters */}
                  <p lang="gu" className="mt-2 text-[22px] leading-snug text-white sm:mt-3 sm:text-[30px]">
                    {hotspot.name_gu}
                  </p>
                  <p className="mt-1.5 text-[16px] text-white/80 sm:mt-2 sm:text-[18px]">{hotspot.area}</p>
                  {/* a guide sign's lower panel, ruled off from the name */}
                  <div className="mt-6 border-t-2 border-white/85 pt-4 text-[15px] sm:mt-8 sm:pt-5 sm:text-[17px]">
                    <SignReading latest={latest} />
                  </div>
                </>
              ) : (
                <>
                  <h1 id="junction-heading" className="sr-only">
                    Loading the junction
                  </h1>
                  {/* the same lines at the same sizes, so the page below doesn't move when the name arrives */}
                  <div aria-hidden>
                    <p className="display min-h-10 text-[32px] sm:text-[48px] lg:text-[56px]">
                      <SignBlank className="w-3/5" />
                    </p>
                    <p className="mt-2 text-[22px] leading-snug sm:mt-3 sm:text-[30px]">
                      <SignBlank className="w-2/5" />
                    </p>
                    <p className="mt-1.5 text-[16px] sm:mt-2 sm:text-[18px]">
                      <SignBlank className="w-28" />
                    </p>
                    <p className="mt-6 border-t-2 border-white/85 pt-4 text-[15px] sm:mt-8 sm:pt-5 sm:text-[17px]">
                      <SignBlank className="w-1/2" />
                      {/* on phones the time stands on a line of its own */}
                      <span className="mt-1 block sm:hidden">
                        <SignBlank className="w-1/3" />
                      </span>
                    </p>
                  </div>
                </>
              )}
            </div>
            {/* the sign's two posts, down to the road */}
            <div className="mx-auto flex h-12 w-1/2 max-w-[440px] justify-between sm:h-20" aria-hidden>
              <span className="w-2 bg-[var(--scene-post)] sm:w-3" />
              <span className="w-2 bg-[var(--scene-post)] sm:w-3" />
            </div>
          </div>
        </div>

        <div ref={roadRef} data-paused={!roadOnScreen}>
          <Road ratio={fresh?.congestion_ratio ?? 0.8} moving={fresh != null} />
        </div>
      </div>
    </section>
  )
}
