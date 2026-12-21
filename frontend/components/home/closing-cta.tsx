/**
 * closing-cta.tsx: the last band on the home page, drawn as a guide sign like the
 * live map's frame: a big white sign arrow pointing ahead beside the invitation to
 * plan a trip, with a second way in to how the forecasts work.
 */

import Link from "next/link"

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
      <div className="sign flex flex-col gap-8 px-7 py-10 sm:flex-row sm:items-center sm:gap-12 sm:px-14 sm:py-16 lg:gap-16 lg:px-20 lg:py-20">
        <AheadArrow className="h-16 w-auto shrink-0 sm:h-36 lg:h-44" />
        <div className="max-w-2xl">
          <h2 id="closing-cta-heading" className="display text-[34px] text-white sm:text-[48px] lg:text-[56px]">
            Know when to leave before you step out.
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
    </section>
  )
}
