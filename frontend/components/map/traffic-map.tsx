"use client"

/**
 * traffic-map.tsx: wrapper that loads the Leaflet map only in the browser.
 * Leaflet touches `window` when imported, so it must never run on the server.
 */

import dynamic from "next/dynamic"
import type { TrafficMapProps } from "@/components/map/traffic-map-inner"
import { PanelErrorBoundary } from "@/components/states/panel-error-boundary"

const TrafficMapInner = dynamic(() => import("./traffic-map-inner"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-muted motion-reduce:animate-none" aria-label="Loading the map" />,
})

export function TrafficMap(props: TrafficMapProps) {
  // `relative z-0` keeps Leaflet's high z-index panes below the header and panels.
  return (
    <div className="relative z-0 h-full w-full">
      <PanelErrorBoundary title="The live map could not load">
        <TrafficMapInner {...props} />
      </PanelErrorBoundary>
    </div>
  )
}
