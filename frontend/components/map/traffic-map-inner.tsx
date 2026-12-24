"use client"

/**
 * traffic-map-inner.tsx: a soft grey map of Ahmedabad with one marker per junction,
 * over roads coloured by live traffic when NEXT_PUBLIC_TOMTOM_MAP_KEY is set.
 * Slow and jammed junctions are labels with their % so they stand out; the rest are
 * small quiet dots until you zoom in, then every junction gets a label. The map's
 * key lives outside it (components/home/live-window.tsx), so it never hides a junction.
 * Loaded only via traffic-map.tsx (ssr: false).
 */

import "leaflet/dist/leaflet.css"
import L from "leaflet"
import { LocateFixed } from "lucide-react"
import Link from "next/link"
import { memo, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react"
import { MapContainer, Marker, Popup, TileLayer, Tooltip, useMapEvents } from "react-leaflet"
import { FitToHotspots } from "@/components/map/fit-to-hotspots"
import { TrafficRoads } from "@/components/map/traffic-roads"
import { WheelZoomAfterClick } from "@/components/map/wheel-zoom-after-click"
import { LevelTag } from "@/components/ui/lamp"
import { escapeHtml, formatPercent } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveHotspot } from "@/lib/types"

const AHMEDABAD_CENTRE: [number, number] = [23.0225, 72.5714]
const CITY_ZOOM = 12
const LABEL_ALL_ZOOM = 13 // from this zoom on, every junction shows its %
const ROADS_KEY = process.env.NEXT_PUBLIC_TOMTOM_MAP_KEY // map tiles only, never the collector's key

export interface TrafficMapProps {
  hotspots: LiveHotspot[]
  focusedId: string | null
  onFocusChange: (id: string | null) => void
  /** Told whether the live-traffic roads are showing, so the key can mention them. */
  onRoadsChange?: (hasRoads: boolean) => void
}

/** A CSS-only marker (no image files, which break in bundlers), centred on the junction. */
function markerIcon(hotspot: LiveHotspot, isFocused: boolean, isLabelled: boolean): L.DivIcon {
  const { fill, label } = LEVELS[hotspot.level]
  const percent = formatPercent(hotspot.congestion_ratio)
  // Leaflet makes the marker a button; this is its name for screen readers
  const spoken = `<span class="sr-only">${escapeHtml(hotspot.name)}: ${label}, ${percent}</span>`
  const state = `style="--c:${fill}" data-stale="${hotspot.is_stale}" data-focused="${isFocused}"`
  return L.divIcon({
    className: "",
    iconSize: [0, 0],
    html: isLabelled
      ? `<span class="tf-pin" ${state} aria-hidden="true"><i></i>${percent}</span>${spoken}`
      : `<span class="tf-dot" ${state}></span>${spoken}`,
  })
}

function MapWatcher({
  programmaticRef,
  onZoom,
  onUserMove,
  onAutoFit,
}: {
  programmaticRef: MutableRefObject<boolean>
  onZoom: (zoom: number) => void
  onUserMove: () => void
  onAutoFit: () => void
}) {
  const map = useMapEvents({
    zoomend: () => onZoom(map.getZoom()),
    moveend: () => {
      if (programmaticRef.current) {
        programmaticRef.current = false
        onAutoFit()
      } else {
        onUserMove()
      }
    },
  })
  return null
}

const JunctionMarker = memo(function JunctionMarker({
  hotspot,
  isFocused,
  isLabelled,
  onFocusChange,
}: {
  hotspot: LiveHotspot
  isFocused: boolean
  isLabelled: boolean
  onFocusChange: (id: string | null) => void
}) {
  const icon = useMemo(
    () => markerIcon(hotspot, isFocused, isLabelled),
    [hotspot, isFocused, isLabelled],
  )
  const eventHandlers = useMemo(
    () => ({
      mouseover: () => onFocusChange(hotspot.id),
      mouseout: () => onFocusChange(null),
    }),
    [hotspot.id, onFocusChange],
  )
  return (
    <Marker
      position={[hotspot.lat, hotspot.lon]}
      icon={icon}
      // focused on top, then labels, slowest first
      zIndexOffset={(isFocused ? 2000 : isLabelled ? 1000 : 0) + Math.round((1 - hotspot.congestion_ratio) * 100)}
      eventHandlers={eventHandlers}
    >
      <Tooltip direction="top" offset={[0, isLabelled ? -14 : -8]} className="tf-tooltip">
        {hotspot.name}
      </Tooltip>
      <Popup>
        <p className="!m-0 pr-6 text-sm font-semibold">{hotspot.name}</p>
        <p className="!mx-0 !mt-1.5 !mb-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
          <LevelTag level={hotspot.level} className="text-[12px]" />
          <span className="readout text-muted-foreground">
            {formatPercent(hotspot.congestion_ratio)} of free flow{hotspot.is_stale && ", delayed"}
          </span>
        </p>
        <Link href={`/hotspots/${hotspot.id}`} className="btn btn-secondary mt-3 h-8 w-full text-[13px] !text-foreground">
          Open junction
        </Link>
      </Popup>
    </Marker>
  )
})

export default function TrafficMapInner({ hotspots, focusedId, onFocusChange, onRoadsChange }: TrafficMapProps) {
  const [hasRoads, setHasRoads] = useState(false)
  useEffect(() => onRoadsChange?.(hasRoads), [hasRoads, onRoadsChange])
  const [zoom, setZoom] = useState(CITY_ZOOM)
  const [isMoved, setIsMoved] = useState(false)
  const [resetToken, setResetToken] = useState(0)
  const programmaticRef = useRef(false)

  return (
    <>
      {/* quarter-step zoom, so the city view frames the junctions closely instead of stopping a whole level short */}
      <MapContainer center={AHMEDABAD_CENTRE} zoom={CITY_ZOOM} zoomSnap={0.25} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          className="tf-paper-tiles"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, traffic data &copy; TomTom'
        />
        {ROADS_KEY && <TrafficRoads apiKey={ROADS_KEY} onStatusChange={setHasRoads} />}
        <FitToHotspots hotspots={hotspots} resetToken={resetToken} programmaticRef={programmaticRef} />
        <WheelZoomAfterClick />
        <MapWatcher
          programmaticRef={programmaticRef}
          onZoom={setZoom}
          onUserMove={() => setIsMoved(true)}
          onAutoFit={() => setIsMoved(false)}
        />
        {hotspots.map((hotspot) => {
          const isFocused = focusedId === hotspot.id
          const isLabelled = isFocused || zoom >= LABEL_ALL_ZOOM || (LEVELS[hotspot.level].pulse && !hotspot.is_stale)
          return (
            <JunctionMarker
              key={hotspot.id}
              hotspot={hotspot}
              isFocused={isFocused}
              isLabelled={isLabelled}
              onFocusChange={onFocusChange}
            />
          )
        })}
      </MapContainer>
      {isMoved && hotspots.length > 0 && (
        <button
          type="button"
          onClick={() => {
            setResetToken((token) => token + 1)
            setIsMoved(false)
          }}
          className="animate-pop absolute right-3 bottom-8 z-[1000] inline-flex h-8 items-center gap-1.5 rounded-full border border-border-strong bg-card/95 px-3 text-[12px] font-medium shadow-[var(--shadow-sm)] backdrop-blur-sm transition-colors hover:bg-muted"
          aria-label="Reset map view to show all junctions"
        >
          <LocateFixed className="size-3.5" strokeWidth={1.75} aria-hidden />
          Reset view
        </button>
      )}
    </>
  )
}
