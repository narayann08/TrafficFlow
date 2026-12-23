"use client"

/**
 * traffic-roads.tsx: colours the city's main roads by how slow they are right now.
 *
 * The browser loads TomTom's traffic tiles directly and nothing is saved, because
 * their terms don't allow storing or re-serving them (docs: decisions-log.md, D-03).
 * Roads are drawn as SVG so they use our level colours and follow the theme.
 */

import { VectorTile } from "@mapbox/vector-tile"
import L from "leaflet"
import { PbfReader } from "pbf"
import { useEffect } from "react"
import { useMap } from "react-leaflet"
import { LEVEL_ORDER, LEVELS } from "@/lib/levels"
import type { Level } from "@/lib/types"

const TILE_URL = "https://api.tomtom.com/traffic/map/4/tile/flow/relative"
const REFRESH_MS = 15 * 60_000 // each refresh costs about 20 tiles of the free monthly quota
const SVG_NS = "http://www.w3.org/2000/svg"
const TILE_SIZE_PX = 256
// the same main roads as backend/app/services/flow_tiles.py
const MAIN_ROADS = new Set([
  "Motorway",
  "International road",
  "Major road",
  "Secondary road",
  "Connecting road",
  "Major local road",
])

type RoadState = Level | "closed"

// The roads are background: thin and faint, so the junction readings on top stand out.
// Free-flowing roads are fainter still, so the jams are what you see.
const ROAD_STYLES: Record<RoadState, { color: string; width: number; opacity: number; dashes?: string }> = {
  low: { color: LEVELS.low.fill, width: 1, opacity: 0.25 },
  normal: { color: LEVELS.normal.fill, width: 1.25, opacity: 0.45 },
  high: { color: LEVELS.high.fill, width: 1.75, opacity: 0.6 },
  heavy: { color: LEVELS.heavy.fill, width: 2, opacity: 0.7 },
  closed: { color: "var(--foreground)", width: 1.5, opacity: 0.5, dashes: "2 4" },
}
const DRAW_ORDER: RoadState[] = [...LEVEL_ORDER, "closed"] // the worst roads go on top

function ratioToLevel(ratio: number): Level {
  return LEVEL_ORDER.find((level) => ratio >= LEVELS[level].minRatio) ?? "heavy"
}

/** Read one tile into an SVG path per road state, plus the size of the tile's grid. */
function readTile(content: ArrayBuffer): { paths: Map<RoadState, string>; extent: number } {
  const paths = new Map<RoadState, string>()
  let extent = 4096
  for (const layer of Object.values(new VectorTile(new PbfReader(content)).layers)) {
    extent = layer.extent
    for (let index = 0; index < layer.length; index++) {
      const road = layer.feature(index)
      if (!MAIN_ROADS.has(String(road.properties.road_type))) continue
      const rawLevel = road.properties.traffic_level
      if (!road.properties.road_closure && (typeof rawLevel !== "number" || !Number.isFinite(rawLevel))) continue
      const state = road.properties.road_closure ? "closed" : ratioToLevel(Number(rawLevel))
      const lines = road.loadGeometry().map((line) => `M${line.map((point) => `${point.x} ${point.y}`).join("L")}`)
      paths.set(state, (paths.get(state) ?? "") + lines.join(""))
    }
  }
  return { paths, extent }
}

function drawRoads(svg: SVGSVGElement, content: ArrayBuffer) {
  const { paths, extent } = readTile(content)
  svg.setAttribute("viewBox", `0 0 ${extent} ${extent}`)
  for (const state of DRAW_ORDER) {
    const path = document.createElementNS(SVG_NS, "path")
    const { color, width, opacity, dashes } = ROAD_STYLES[state]
    path.setAttribute("d", paths.get(state) ?? "")
    path.setAttribute("vector-effect", "non-scaling-stroke")
    path.style.cssText = `fill:none;stroke:${color};stroke-width:${width}px;stroke-opacity:${opacity};stroke-linejoin:round;stroke-dasharray:${dashes ?? "none"}`
    svg.append(path)
  }
}

interface AbortableTile extends SVGSVGElement {
  __abort?: AbortController
}

const RoadsLayer = L.GridLayer.extend({
  createTile(this: { apiKey: string }, { x, y, z }: L.Coords, done: L.DoneCallback) {
    const svg = document.createElementNS(SVG_NS, "svg") as AbortableTile
    svg.setAttribute("width", String(TILE_SIZE_PX))
    svg.setAttribute("height", String(TILE_SIZE_PX))
    const controller = new AbortController()
    svg.__abort = controller
    fetch(`${TILE_URL}/${z}/${x}/${y}.pbf?key=${encodeURIComponent(this.apiKey)}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Traffic tile failed: HTTP ${response.status}`)
        return response.arrayBuffer()
      })
      .then((content) => {
        drawRoads(svg, content)
        done(undefined, svg as unknown as HTMLElement)
      })
      .catch((error: Error) => {
        if (error.name === "AbortError") return
        done(error, svg as unknown as HTMLElement)
      })
    return svg
  },
})

interface TrafficRoadsProps {
  apiKey: string
  onStatusChange: (isWorking: boolean) => void // false if TomTom refuses or can't be reached
}

export function TrafficRoads({ apiKey, onStatusChange }: TrafficRoadsProps) {
  const map = useMap()

  useEffect(() => {
    const layer: L.GridLayer = new (RoadsLayer as unknown as new (options: L.GridLayerOptions) => L.GridLayer)({
      tileSize: TILE_SIZE_PX,
      zIndex: 2, // above the paper map, below the junction markers
    })
    Object.assign(layer, { apiKey })
    let loadedAny = false
    let consecutiveErrors = 0
    layer.on("tileload", () => {
      loadedAny = true
      consecutiveErrors = 0
      onStatusChange(true)
    })
    layer.on("tileerror", () => {
      consecutiveErrors += 1
      if (!loadedAny || consecutiveErrors >= 3) onStatusChange(false)
    })
    layer.on("tileunload", (event: L.TileEvent) => {
      ;(event.tile as unknown as AbortableTile).__abort?.abort()
    })
    layer.addTo(map)
    const timer = setInterval(() => {
      if (!document.hidden) layer.redraw()
    }, REFRESH_MS)
    return () => {
      clearInterval(timer)
      layer.remove()
    }
  }, [map, apiKey, onStatusChange])

  return null
}
