"use client"

/**
 * traffic-map-inner.tsx: the real Leaflet map of Ahmedabad with one coloured
 * circle per junction. Loaded only via traffic-map.tsx (ssr: false).
 */

import "leaflet/dist/leaflet.css"
import Link from "next/link"
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet"
import { formatNumber, formatSpeed } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveHotspot } from "@/lib/types"

const AHMEDABAD_CENTRE: [number, number] = [23.0225, 72.5714]
const CITY_ZOOM = 12
const MARKER_RADIUS_PX = 10
const FRESH_OPACITY = 0.8
const STALE_OPACITY = 0.3 // faded marker = old reading

export default function TrafficMapInner({ hotspots }: { hotspots: LiveHotspot[] }) {
  return (
    <MapContainer center={AHMEDABAD_CENTRE} zoom={CITY_ZOOM} className="h-[420px] w-full">
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · Traffic data &copy; TomTom'
      />
      {hotspots.map((hotspot) => (
        // CircleMarker needs no image files (Leaflet's default pin images break in bundlers)
        <CircleMarker
          key={hotspot.id}
          center={[hotspot.lat, hotspot.lon]}
          radius={MARKER_RADIUS_PX}
          pathOptions={{
            color: LEVELS[hotspot.level].color,
            fillOpacity: hotspot.is_stale ? STALE_OPACITY : FRESH_OPACITY,
          }}
        >
          <Popup>
            <strong>{hotspot.name}</strong>
            <br />
            {LEVELS[hotspot.level].label}: {formatNumber(hotspot.current_speed_kmph)} /{" "}
            {formatSpeed(hotspot.free_flow_speed_kmph)}
            {hotspot.is_stale && (
              <>
                <br />
                <em>Reading is delayed</em>
              </>
            )}
            <br />
            <Link href={`/hotspots/${hotspot.id}`}>Details →</Link>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
