"use client"

/**
 * traffic-map-inner.tsx: a soft grey map of Ahmedabad with one marker per junction,
 * over roads coloured by live traffic when NEXT_PUBLIC_TOMTOM_MAP_KEY is set.
 * Slow and jammed junctions are labels with their % so they stand out; the rest are
 * small quiet dots until you zoom in, then every junction gets a label.
 * Loaded only via traffic-map.tsx (ssr: false).
 */

import "leaflet/dist/leaflet.css"
import L from "leaflet"
import { Info, LocateFixed } from "lucide-react"
import Link from "next/link"
import { useRef, useState, type MutableRefObject } from "react"
import { MapContainer, Marker, Popup, TileLayer, Tooltip, useMapEvents } from "react-leaflet"
import { FitToHotspots } from "@/components/map/fit-to-hotspots"
import { TrafficRoads } from "@/components/map/traffic-roads"
import { WheelZoomAfterClick } from "@/components/map/wheel-zoom-after-click"
import { Lamp, LevelTag } from "@/components/ui/lamp"
import { formatPercent } from "@/lib/format"
import { LEVEL_ORDER, LEVELS } from "@/lib/levels"
import type { LiveHotspot } from "@/lib/types"

const AHMEDABAD_CENTRE: [number, number] = [23.0225, 72.5714]
const CITY_ZOOM = 12
const LABEL_ALL_ZOOM = 13 // from this zoom on, every junction shows its %
const ROADS_KEY = process.env.NEXT_PUBLIC_TOMTOM_MAP_KEY // map tiles only, never the collector's key

export interface TrafficMapProps {
  hotspots: LiveHotspot[]
  focusedId: string | null
  onFocusChange: (id: string | null) => void
}

/** A CSS-only marker (no image files, which break in bundlers), centred on the junction. */
function markerIcon(hotspot: LiveHotspot, isFocused: boolean, isLabelled: boolean): L.DivIcon {
  const { fill } = LEVELS[hotspot.level]
  const state = `style="--c:${fill}" data-stale="${hotspot.is_stale}" data-focused="${isFocused}"`
  return L.divIcon({
    className: "",
    iconSize: [0, 0],
    html: isLabelled
      ? `<span class="tf-pin" ${state}><i></i>${formatPercent(hotspot.congestion_ratio)}</span>`
      : `<span class="tf-dot" ${state}></span>`,
  })
}

/** Visual key with real swatches: closed on phones so it doesn't hide the map. */
function MapKey({ hasRoads }: { hasRoads: boolean }) {
  const [isOpen, setIsOpen] = useState(() => window.matchMedia("(min-width: 1024px)").matches)
  return (
    <div className="absolute bottom-8 left-3 z-[1000] flex max-w-[calc(100%-1.5rem)] flex-col items-start gap-2">
      {isOpen && (
        <div
          id="map-key"
          className="animate-pop space-y-2 rounded-[10px] border border-border bg-card/95 px-3 py-2.5 text-[12px] leading-4 text-muted-foreground shadow-[var(--shadow-sm)] backdrop-blur-sm"
        >
          <ul className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {LEVEL_ORDER.map((level) => (
              <li key={level} className="inline-flex items-center gap-1.5 text-foreground">
                <Lamp level={level} />
                <span>{LEVELS[level].label}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 items-center gap-1 rounded-full border border-border-strong bg-card px-1.5 text-[10px] font-medium text-foreground">
                <span className="size-1.5 rounded-full" style={{ backgroundColor: LEVELS.high.fill }} />
                52%
              </span>
              Slow junction
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block size-2.5 rounded-full border-2 border-card shadow-[0_0_0_1px_var(--border-strong)]"
                style={{ backgroundColor: LEVELS.low.fill }}
              />
              Moving freely
            </span>
            {hasRoads && <span>Roads: live traffic</span>}
          </div>
        </div>
      )}
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls="map-key"
        onClick={() => setIsOpen((open) => !open)}
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border-strong bg-card/95 px-3 text-[12px] font-medium shadow-[var(--shadow-sm)] backdrop-blur-sm transition-colors hover:bg-muted"
      >
        <Info className="size-3.5" strokeWidth={1.75} aria-hidden />
        {isOpen ? "Hide key" : "Key"}
      </button>
    </div>
  )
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

export default function TrafficMapInner({ hotspots, focusedId, onFocusChange }: TrafficMapProps) {
  const [hasRoads, setHasRoads] = useState(false)
  const [zoom, setZoom] = useState(CITY_ZOOM)
  const [isMoved, setIsMoved] = useState(false)
  const [resetToken, setResetToken] = useState(0)
  const programmaticRef = useRef(false)

  return (
    <>
      <MapContainer center={AHMEDABAD_CENTRE} zoom={CITY_ZOOM} scrollWheelZoom={false} className="h-full w-full">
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
            <Marker
              key={hotspot.id}
              position={[hotspot.lat, hotspot.lon]}
              icon={markerIcon(hotspot, isFocused, isLabelled)}
              // focused on top, then labels, slowest first
              zIndexOffset={(isFocused ? 2000 : isLabelled ? 1000 : 0) + Math.round((1 - hotspot.congestion_ratio) * 100)}
              eventHandlers={{ mouseover: () => onFocusChange(hotspot.id), mouseout: () => onFocusChange(null) }}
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
        })}
      </MapContainer>
      <MapKey hasRoads={hasRoads} />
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
