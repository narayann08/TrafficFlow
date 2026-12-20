/**
 * route-guess.ts: turns "from this area to that area" into up to 3 junctions on the way,
 * in the order you would pass them, so people can plan by place instead of knowing
 * junction names. A guess, not a road route: it takes the junctions near the
 * straight line between the two areas, and the planner shows them for checking.
 */

interface Point {
  lat: number
  lon: number
}

interface Junction extends Point {
  id: string
  area: string
}

const KM_PER_DEG_LAT = 111.2
const MIN_CORRIDOR_KM = 1 // a junction this close to the line counts as "on the way"…
const CORRIDOR_SHARE = 0.15 // …or within this share of the trip's length, if wider

/** Flat x/y in km around a reference latitude: fine at city scale. */
function toKm(point: Point, refLat: number): { x: number; y: number } {
  return { x: point.lon * KM_PER_DEG_LAT * Math.cos((refLat * Math.PI) / 180), y: point.lat * KM_PER_DEG_LAT }
}

/** Each area's centre: the mean position of its junctions. */
export function areaCentres(junctions: Junction[]): Map<string, Point> {
  const sums = new Map<string, { lat: number; lon: number; count: number }>()
  for (const junction of junctions) {
    const sum = sums.get(junction.area) ?? { lat: 0, lon: 0, count: 0 }
    sums.set(junction.area, { lat: sum.lat + junction.lat, lon: sum.lon + junction.lon, count: sum.count + 1 })
  }
  return new Map([...sums].map(([area, sum]) => [area, { lat: sum.lat / sum.count, lon: sum.lon / sum.count }]))
}

/** Up to `max` junction ids between two points, in the order you would pass them. */
export function junctionsOnTheWay(junctions: Junction[], from: Point, to: Point, max: number): string[] {
  const refLat = (from.lat + to.lat) / 2
  const a = toKm(from, refLat)
  const b = toKm(to, refLat)
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSq = dx * dx + dy * dy
  const length = Math.sqrt(lengthSq)
  const corridor = Math.max(MIN_CORRIDOR_KM, CORRIDOR_SHARE * length)

  const placed = junctions.map((junction) => {
    const p = toKm(junction, refLat)
    const along = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq))
    const distance = Math.hypot(p.x - (a.x + along * dx), p.y - (a.y + along * dy))
    return { id: junction.id, along, distance }
  })
  const onTheWay = placed.filter((junction) => junction.distance <= corridor).sort((x, y) => x.along - y.along || x.distance - y.distance)
  if (onTheWay.length <= max) return onTheWay.map((junction) => junction.id)
  if (max === 1) return [onTheWay[0].id]
  // more than fit: the first, the last and evenly spread ones between, so the whole trip is covered
  const picks = Array.from({ length: max }, (_, index) => onTheWay[Math.round((index * (onTheWay.length - 1)) / (max - 1))])
  return [...new Set(picks.map((junction) => junction.id))]
}
