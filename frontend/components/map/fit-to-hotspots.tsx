"use client"

/**
 * fit-to-hotspots.tsx: frames all junctions once when the map opens, so every
 * marker is visible whatever the screen size.
 */

import { useEffect, useRef } from "react"
import { useMap } from "react-leaflet"
import type { LiveHotspot } from "@/lib/types"

const EDGE_ROOM_PX = 36
const MAX_ZOOM = 14

export function FitToHotspots({ hotspots }: { hotspots: LiveHotspot[] }) {
  const map = useMap()
  const hasFitted = useRef(false)

  useEffect(() => {
    if (hasFitted.current || hotspots.length === 0) return
    hasFitted.current = true
    map.fitBounds(
      hotspots.map((hotspot) => [hotspot.lat, hotspot.lon] as [number, number]),
      { padding: [EDGE_ROOM_PX, EDGE_ROOM_PX], maxZoom: MAX_ZOOM },
    )
  }, [map, hotspots])

  return null
}
