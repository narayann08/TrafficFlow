/**
 * junction-sign.tsx: the end of the Live page, drawn like a blue road sign:
 * every junction in alphabetical order with its level and speed, so a visitor
 * can find their own. Data: GET /api/traffic/live.
 */

import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveHotspot } from "@/lib/types"

export function JunctionSign({ hotspots }: { hotspots: LiveHotspot[] }) {
  const byName = [...hotspots].sort((a, b) => a.name.localeCompare(b.name))
  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
      <div className="rounded-[20px] bg-sign p-2 text-white">
        <div className="grid gap-8 rounded-[12px] border-2 border-white px-5 py-8 sm:px-10 sm:py-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
          <h2 className="display text-4xl text-balance sm:text-5xl">Check your junction before you leave</h2>
          <ul className="grid content-start gap-x-10 sm:grid-cols-2">
            {byName.map((hotspot) => (
              <li key={hotspot.id} className="border-b border-white/25">
                <Link
                  href={`/hotspots/${hotspot.id}`}
                  className="group flex min-h-14 items-center justify-between gap-3 py-2 focus-visible:outline-white"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold underline-offset-4 group-hover:underline">{hotspot.name}</span>
                    <span className="readout block text-[13px] text-white/85">
                      {LEVELS[hotspot.level].label}, {formatPercent(hotspot.congestion_ratio)} of free flow
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
