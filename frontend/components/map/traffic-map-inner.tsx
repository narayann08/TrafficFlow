"use client"

/**
 * traffic-map-inner.tsx: a soft grey map of Ahmedabad with one level-coloured marker
 * per junction (slow and jammed ones a little larger), over roads coloured by live traffic when
 * NEXT_PUBLIC_TOMTOM_MAP_KEY is set. Loaded only via traffic-map.tsx (ssr: false).
 */

import "leaflet/dist/leaflet.css"
import L from "leaflet"
import Link from "next/link"
import { useState } from "react"
import { MapContainer, Marker, Popup, TileLayer, Tooltip } from "react-leaflet"
import { FitToHotspots } from "@/components/map/fit-to-hotspots"
import { TrafficRoads } from "@/components/map/traffic-roads"
import { WheelZoomAfterClick } from "@/components/map/wheel-zoom-after-click"
import { formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveHotspot } from "@/lib/types"

const AHMEDABAD_CENTRE: [number, number] = [23.0225, 72.5714]
const CITY_ZOOM = 12
const MARKER_SIZE_PX = 16
const ROADS_KEY = process.env.NEXT_PUBLIC_TOMTOM_MAP_KEY // map tiles only, never the collector's key

export interface TrafficMapProps {
  hotspots: LiveHotspot[]
  focusedId: string | null
  onFocusChange: (id: string | null) => void
}

/** A CSS-only marker (no image files, which break in bundlers). */
function markerIcon(hotspot: LiveHotspot, isFocused: boolean): L.DivIcon {
  const { fill, pulse } = LEVELS[hotspot.level]
  const isAlert = pulse && !hotspot.is_stale
  return L.divIcon({
    className: "",
    iconSize: [MARKER_SIZE_PX, MARKER_SIZE_PX],
    html: `<span class="tf-marker" style="--c:${fill}" data-alert="${isAlert}" data-stale="${hotspot.is_stale}" data-focused="${isFocused}"></span>`,
  })
}

export default function TrafficMapInner({ hotspots, focusedId, onFocusChange }: TrafficMapProps) {
  const [hasRoads, setHasRoads] = useState(false)
  return (
    <>
      <MapContainer center={AHMEDABAD_CENTRE} zoom={CITY_ZOOM} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          className="tf-paper-tiles"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, traffic data &copy; TomTom'
        />
        {ROADS_KEY && <TrafficRoads apiKey={ROADS_KEY} onStatusChange={setHasRoads} />}
        <FitToHotspots hotspots={hotspots} />
        <WheelZoomAfterClick />
        {hotspots.map((hotspot) => (
          <Marker
            key={hotspot.id}
            position={[hotspot.lat, hotspot.lon]}
            icon={markerIcon(hotspot, focusedId === hotspot.id)}
            zIndexOffset={focusedId === hotspot.id ? 1000 : 0}
            eventHandlers={{ mouseover: () => onFocusChange(hotspot.id), mouseout: () => onFocusChange(null) }}
          >
            <Tooltip direction="top" offset={[0, -10]} className="tf-tooltip">
              {hotspot.name}
            </Tooltip>
            <Popup>
              <p className="!m-0 text-sm font-medium">{hotspot.name}</p>
              <p className="!m-0 mt-1 flex items-center gap-2 text-[12px]">
                <span className="font-medium" style={{ color: LEVELS[hotspot.level].color }}>
                  {LEVELS[hotspot.level].label}
                </span>
                <span className="readout text-muted-foreground">
                  {formatPercent(hotspot.congestion_ratio)} of free flow{hotspot.is_stale && ", delayed"}
                </span>
              </p>
              <Link href={`/hotspots/${hotspot.id}`} className="btn btn-secondary mt-3 h-8 w-full text-[13px] !text-foreground">
                Open junction
              </Link>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      {hasRoads && (
        <p className="pointer-events-none absolute bottom-8 left-3 z-[1000] max-w-[calc(100%-1.5rem)] rounded-[8px] border border-border bg-card/95 px-3 py-2 text-[12px] leading-5 text-muted-foreground shadow-[var(--shadow-sm)] backdrop-blur-sm">
          <span className="font-medium text-foreground">Roads:</span> live, faint when free flowing.{" "}
          <span className="font-medium text-foreground">Dots:</span> our readings, every 30 min.
        </p>
      )}
    </>
  )
}
