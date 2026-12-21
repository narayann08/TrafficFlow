/**
 * closing-cta.tsx: a calm closing band at the bottom of the Live page inviting
 * visitors to test the trip planner or inspect the forecasting pipeline.
 */

import { ArrowRight } from "lucide-react"
import Link from "next/link"

export function ClosingCta() {
  return (
    <section className="shell" aria-labelledby="closing-cta-heading">
      <div className="panel flex flex-col items-start justify-between gap-6 p-6 sm:p-10 lg:flex-row lg:items-center">
        <div className="max-w-xl">
          <h2 id="closing-cta-heading" className="display text-[28px] sm:text-[36px]">
            Know when to leave before you step out.
          </h2>
          <p className="mt-3 text-[15px] leading-6 text-soft">
            Pick up to three junctions on your route and compare every half hour—no account, no guesswork, just real Ahmedabad readings and
            checked forecasts.
          </p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link href="/plan" className="btn btn-primary btn-lg justify-center">
            Plan a trip
            <ArrowRight className="size-4" strokeWidth={2} aria-hidden />
          </Link>
          <Link href="/model" className="btn btn-secondary btn-lg justify-center">
            How it works
          </Link>
        </div>
      </div>
    </section>
  )
}
