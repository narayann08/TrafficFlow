"use client"

/**
 * junction-map-inner.tsx: where one junction is, and which roads were measured.
 * The 250 m circle is the area the readings cover; outside it the map is dimmed, so
 * the main roads inside (coloured live when NEXT_PUBLIC_TOMTOM_MAP_KEY is set) are
 * the ones that count. Loaded only via junction-map.tsx (ssr: false).
 */

import "leaflet/dist/leaflet.css"
import L from "leaflet"
import { useMemo } from "react"
import { Circle, MapContainer, Marker, Polygon, TileLayer } from "react-leaflet"
import { TrafficRoads } from "@/components/map/traffic-roads"
import { WheelZoomAfterClick } from "@/components/map/wheel-zoom-after-click"
import { LEVELS } from "@/lib/levels"
import type { Level } from "@/lib/types"

const RADIUS_M = 250 // the same as backend/app/services/flow_tiles.py
const ZOOM = 15
const ROADS_KEY = process.env.NEXT_PUBLIC_TOMTOM_MAP_KEY
const METRES_PER_DEGREE = 111_320
const NOOP = () => {}

export interface JunctionMapProps {
  lat: number
  lon: number
  level: Level | null
  name: string
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

/** A rectangle around the junction with the 250 m circle cut out: the dimmed outside. */
function outsideMask(lat: number, lon: number): [number, number][][] {
  const pad = 0.2
  const outer: [number, number][] = [
    [lat - pad, lon - pad],
    [lat - pad, lon + pad],
    [lat + pad, lon + pad],
    [lat + pad, lon - pad],
  ]
  const latStep = RADIUS_M / METRES_PER_DEGREE
  const lonStep = latStep / Math.cos((lat * Math.PI) / 180)
  const hole = Array.from({ length: 72 }, (_, index) => {
    const angle = (index / 72) * 2 * Math.PI
    return [lat + latStep * Math.sin(angle), lon + lonStep * Math.cos(angle)] as [number, number]
  })
  return [outer, hole]
}

export default function JunctionMapInner({ lat, lon, level, name }: JunctionMapProps) {
  const mask = useMemo(() => outsideMask(lat, lon), [lat, lon])
  const icon = useMemo(
    () =>
      L.divIcon({
        className: "",
        iconSize: [0, 0],
        html: `<span class="tf-dot" style="--c:${level ? LEVELS[level].fill : "var(--muted-foreground)"}" title="${escapeHtml(name)}"></span>`,
      }),
    [level, name],
  )
  return (
    <MapContainer center={[lat, lon]} zoom={ZOOM} scrollWheelZoom={false} className="h-full w-full">
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        className="tf-paper-tiles"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, traffic &copy; TomTom'
      />
      {ROADS_KEY && <TrafficRoads apiKey={ROADS_KEY} onStatusChange={NOOP} />}
      <WheelZoomAfterClick />
      <Polygon positions={mask} pathOptions={{ className: "tf-mask", interactive: false }} />
      <Circle center={[lat, lon]} radius={RADIUS_M} pathOptions={{ className: "tf-radius", interactive: false }} />
      <Marker position={[lat, lon]} icon={icon} interactive={false} />
    </MapContainer>
  )
}
