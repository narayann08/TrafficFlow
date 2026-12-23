"use client"

/**
 * fit-to-hotspots.tsx: frames the shown junctions when the map opens and whenever a
 * search changes them. New readings for the same junctions never move the map.
 */

import { useEffect, useRef, type MutableRefObject } from "react"
import { useMap } from "react-leaflet"
import type { LiveHotspot } from "@/lib/types"

const EDGE_ROOM_PX = 36
const MAX_ZOOM = 14

export function FitToHotspots({
  hotspots,
  resetToken = 0,
  programmaticRef,
}: {
  hotspots: LiveHotspot[]
  resetToken?: number
  programmaticRef?: MutableRefObject<boolean>
}) {
  const map = useMap()
  const fittedKey = useRef("")

  useEffect(() => {
    const ids = hotspots
      .map((hotspot) => hotspot.id)
      .sort()
      .join()
    const key = `${resetToken}:${ids}`
    if (hotspots.length === 0 || fittedKey.current === key) return
    const isFirst = fittedKey.current === ""
    fittedKey.current = key
    if (programmaticRef) programmaticRef.current = true
    // the map opens in place; only a later change (search, Reset view) glides there
    const animate = !isFirst && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    map.fitBounds(
      hotspots.map((hotspot) => [hotspot.lat, hotspot.lon] as [number, number]),
      { padding: [EDGE_ROOM_PX, EDGE_ROOM_PX], maxZoom: MAX_ZOOM, animate },
    )
  }, [map, hotspots, resetToken, programmaticRef])

  return null
}
