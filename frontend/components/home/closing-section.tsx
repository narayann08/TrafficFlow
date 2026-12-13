/**
 * closing-section.tsx: the solid blue block that ends the Live page, sending the
 * visitor back to the map or on to the explanation.
 */

import Link from "next/link"

export function ClosingSection() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
      <div className="rounded-[20px] bg-primary px-6 py-12 text-primary-foreground sm:px-12 sm:py-16">
        <h2 className="display max-w-2xl text-4xl text-balance sm:text-5xl">Check your junction before you leave.</h2>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="#live-map" className="btn bg-primary-foreground text-primary">
            See the live map
          </a>
          <Link href="/model" className="btn border-current">
            How forecasts will work
          </Link>
        </div>
      </div>
    </section>
  )
}
