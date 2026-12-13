"use client"

/**
 * fit-to-hotspots.tsx: frames the shown junctions when the map opens and whenever a
 * search changes them. New readings for the same junctions never move the map.
 */

import { useEffect, useRef } from "react"
import { useMap } from "react-leaflet"
import type { LiveHotspot } from "@/lib/types"

const EDGE_ROOM_PX = 36
const MAX_ZOOM = 14

export function FitToHotspots({ hotspots }: { hotspots: LiveHotspot[] }) {
  const map = useMap()
  const fittedIds = useRef("")

  useEffect(() => {
    const ids = hotspots
      .map((hotspot) => hotspot.id)
      .sort()
      .join()
    if (hotspots.length === 0 || fittedIds.current === ids) return
    fittedIds.current = ids
    map.fitBounds(
      hotspots.map((hotspot) => [hotspot.lat, hotspot.lon] as [number, number]),
      { padding: [EDGE_ROOM_PX, EDGE_ROOM_PX], maxZoom: MAX_ZOOM, animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches },
    )
  }, [map, hotspots])

  return null
}
