"use client"

/**
 * home-hero.tsx: the top of the home page, drawn as Ahmedabad seen from the west
 * bank of the Sabarmati (components/home/city-scene.tsx). The sky is the sky at
 * this hour in Ahmedabad; on it sit the city's state in plain words with a live
 * signal, what TrafficFlow does in one sentence, and the two ways in. Below the
 * skyline, two road signs give West and East Ahmedabad's level, the riverfront road
 * carries traffic as dense and as fast as the city right now, and the live map
 * stands on the pavement in front (components/home/live-window.tsx).
 */

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { phaseAt, Road, sceneStyle, SkyDecor, Skyline } from "@/components/home/city-scene"
import { LiveWindow } from "@/components/home/live-window"
import { RoadSigns } from "@/components/home/road-signs"
import { SignalHead } from "@/components/home/signal-head"
import { useNowIst } from "@/hooks/use-now-ist"
import { LEVELS } from "@/lib/levels"
import type { LiveResponse } from "@/lib/types"

function Headline({ live }: { live: LiveResponse }) {
  const { name, level } = live.city
  if (!level) {
    return (
      <>
        {name} is <SignalHead level={null} /> waiting for a fresh reading
      </>
    )
  }
  return (
    <>
      {name} is <SignalHead level={level} /> {LEVELS[level].cityPhrase}
    </>
  )
}

/** Whether the element is on screen, so the road's traffic stops while nobody can see it. */
function useOnScreen(ref: React.RefObject<HTMLElement | null>): boolean {
  const [onScreen, setOnScreen] = useState(true)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting))
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return onScreen
}

export function HomeHero({ live }: { live: LiveResponse }) {
  const phase = phaseAt(useNowIst())
  const roadRef = useRef<HTMLDivElement>(null)
  const roadOnScreen = useOnScreen(roadRef)
  const count = live.hotspots.length
  const ratio = live.city.average_ratio

  return (
    <section className="stage-width pt-2 sm:pt-3" aria-labelledby="hero-heading">
      <div className="scene" data-phase={phase} style={sceneStyle(phase)}>
        <div className="scene-sky relative">
          <SkyDecor phase={phase} />
          <div className="relative z-10 flex flex-col items-center px-4 pt-20 pb-8 text-center sm:px-8 sm:pt-14 sm:pb-10 lg:pt-16">
            {/* two balanced lines, so the headline stays clear of the sun and the clouds */}
            <h1 id="hero-heading" className="hero-title max-w-[10em] text-[var(--scene-ink)]">
              <Headline live={live} />
            </h1>
            <p className="mt-5 max-w-[46rem] text-[17px] leading-7 text-balance text-[var(--scene-ink-soft)] sm:mt-6 sm:text-[19px] sm:leading-8">
              {/* one string: the compiler dropped the space after {count} when this was JSX text over two lines */}
              {`TrafficFlow reads ${count} of the city's busiest junctions every half hour, compares each with its usual week and forecasts the next seven days, so you know when to leave.`}
            </p>
            {/* on phones both buttons are full width, so they line up */}
            <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link href="/plan" className="btn btn-primary btn-lg justify-center">
                Plan when to leave
              </Link>
              <a href="#live-map" className="btn btn-scene btn-lg justify-center">
                Find your junction
              </a>
            </div>
          </div>

          <div className="relative h-[150px] sm:h-[180px] lg:h-[200px]">
            <Skyline level={live.city.level} night={phase === "night"} className="absolute inset-0 size-full" />
            <RoadSigns hotspots={live.hotspots} className="absolute inset-x-2 bottom-0 z-10 sm:inset-x-6 lg:inset-x-12" />
          </div>
        </div>

        <div ref={roadRef} data-paused={!roadOnScreen}>
          <Road ratio={ratio ?? 0.8} moving={ratio != null} />
        </div>
        <div className="h-1.5 bg-[var(--scene-wall-top)]" aria-hidden />

        <div id="live-map" className="scroll-mt-20 px-2 pt-3 pb-2 sm:px-6 sm:pt-6 sm:pb-6 lg:px-10 lg:pb-10">
          <LiveWindow live={live} />
        </div>
      </div>
    </section>
  )
}
