"use client"

/**
 * traffic-map.tsx: wrapper that loads the Leaflet map only in the browser.
 * Leaflet touches `window` when imported, so it must never run on the server.
 */

import dynamic from "next/dynamic"
import type { LiveHotspot } from "@/lib/types"

const TrafficMapInner = dynamic(() => import("./traffic-map-inner"), {
  ssr: false,
  loading: () => <div className="h-[360px] animate-pulse bg-muted sm:h-[480px]" />,
})

export function TrafficMap({ hotspots }: { hotspots: LiveHotspot[] }) {
  // `relative z-0` keeps Leaflet's high z-index panes under the sticky header.
  return (
    <div className="relative z-0 overflow-hidden rounded-xl border border-border">
      <TrafficMapInner hotspots={hotspots} />
    </div>
  )
}
