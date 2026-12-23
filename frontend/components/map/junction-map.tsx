"use client"

/**
 * junction-map.tsx: the junction page's small map, loaded only in the browser
 * (Leaflet touches `window` when imported). A caption says what the circle means.
 */

import dynamic from "next/dynamic"
import type { JunctionMapProps } from "@/components/map/junction-map-inner"
import { PanelErrorBoundary } from "@/components/states/panel-error-boundary"
import { cn } from "@/lib/utils"

const JunctionMapInner = dynamic(() => import("./junction-map-inner"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-muted motion-reduce:animate-none" aria-label="Loading the map" />,
})

export function JunctionMap({ className, ...props }: JunctionMapProps & { className?: string }) {
  return (
    <figure className={cn("panel flex flex-col overflow-hidden p-0", className)}>
      {/* `relative z-0` keeps Leaflet's high z-index panes below the header. Beside a taller panel it fills the height. */}
      <div className="relative z-0 min-h-64 w-full flex-1" role="region" aria-label={`Map of ${props.name} with the 250 metre area its readings cover`}>
        <PanelErrorBoundary title="The junction map could not load">
          <JunctionMapInner key={`${props.lat},${props.lon}`} {...props} />
        </PanelErrorBoundary>
      </div>
      <figcaption className="border-t border-border px-4 py-2.5 text-[12px] leading-5 text-muted-foreground">
        Readings cover the main roads inside the circle, 250&nbsp;m around the junction.
      </figcaption>
    </figure>
  )
}
