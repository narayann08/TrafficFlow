"use client"

/**
 * wheel-zoom-after-click.tsx: lets the mouse wheel zoom the map once it has been
 * clicked, until the pointer leaves it. Before that the wheel scrolls the page, so
 * passing over the map neither traps the reader nor spends traffic tiles.
 */

import { useEffect } from "react"
import { useMap } from "react-leaflet"

export function WheelZoomAfterClick() {
  const map = useMap()

  useEffect(() => {
    const container = map.getContainer()
    const turnOn = () => map.scrollWheelZoom.enable()
    const turnOff = () => map.scrollWheelZoom.disable()
    // capture: also counts clicks on markers and buttons, which Leaflet keeps to itself
    container.addEventListener("click", turnOn, true)
    container.addEventListener("mouseleave", turnOff)
    return () => {
      container.removeEventListener("click", turnOn, true)
      container.removeEventListener("mouseleave", turnOff)
    }
  }, [map])

  return null
}
