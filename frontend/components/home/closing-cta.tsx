/**
 * closing-cta.tsx: the last band on the home page. A guide sign stands on two posts
 * over the riverfront road on an Ahmedabad evening (components/home/city-scene.tsx),
 * with a big white arrow pointing ahead beside the invitation to plan a trip and a
 * second way in to how the forecasts work.
 */

import Link from "next/link"
import { Road, sceneStyle, SkyDecor, Skyline } from "@/components/home/city-scene"

/** A guide-sign arrow: a thick shaft and a broad head, pointing straight ahead. */
function AheadArrow({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 120" className={className} aria-hidden>
      <path d="M40 0 80 46H54v74H26V46H0z" fill="currentColor" />
    </svg>
  )
}

export function ClosingCta() {
  return (
    <section className="stage-width" aria-labelledby="closing-cta-heading">
      <div className="scene" style={sceneStyle("evening")}>
        <div className="scene-sky relative">
          <SkyDecor phase="evening" />
          <Skyline signal={false} className="absolute inset-x-0 bottom-0 h-[110px] w-full sm:h-[150px] lg:h-[170px]" />
          <div className="relative z-10 px-3 pt-10 sm:px-10 sm:pt-14 lg:pt-16">
            <div className="sign mx-auto flex max-w-[1000px] flex-col gap-6 px-7 py-9 sm:flex-row sm:items-center sm:gap-10 sm:px-12 sm:py-12 lg:gap-14 lg:px-16 lg:py-14">
              <AheadArrow className="h-14 w-auto shrink-0 self-start sm:h-28 sm:self-auto lg:h-36" />
              <div className="max-w-2xl">
                <h2 id="closing-cta-heading" className="display text-[32px] text-white sm:text-[44px] lg:text-[52px]">
                  Know when to leave before you step out
                </h2>
                <p className="mt-4 max-w-xl text-[16px] leading-7 text-white/85 sm:text-[17px]">
                  Pick up to three junctions on your route and see every half hour of the day you&apos;re travelling. No account, just real
                  Ahmedabad readings and forecasts that are checked every night.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link href="/plan" className="btn btn-lg justify-center bg-white text-[var(--sign)] hover:bg-white/90 focus-visible:outline-white">
                    Plan when to leave
                  </Link>
                  <Link href="/model" className="btn btn-lg justify-center border-white/60 text-white hover:bg-white/10 focus-visible:outline-white">
                    How the forecasts work
                  </Link>
                </div>
              </div>
            </div>
            {/* the sign's two posts, down to the road */}
            <div className="mx-auto flex h-16 w-1/2 max-w-[520px] justify-between sm:h-24 lg:h-28" aria-hidden>
              <span className="w-2 bg-[var(--scene-post)] sm:w-3" />
              <span className="w-2 bg-[var(--scene-post)] sm:w-3" />
            </div>
          </div>
        </div>
        <Road ratio={0.85} moving={false} />
      </div>
    </section>
  )
}
