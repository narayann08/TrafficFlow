/**
 * road-wordmark.tsx: "TrafficFlow" as wide as the page and running off its bottom,
 * for the footer. A two-way road winds through the letters, behind one and in front of
 * the next, with its traffic seen from above and keeping left, as in India. The "i" is
 * the logo's signal, standing on its post. Only a picture: nothing in it is live.
 *
 * Drawn in the units the letters are set in: 320 to the em, standing on y = 300.
 */

import { LAMPS } from "@/components/brand/logo"

const LETTERS_WIDTH = 1604 // what the name measures in Overpass at this size; a fallback font is fitted to it

/** Where the road turns: [x, y]. It runs far past the letters, so it crosses the widest window. */
const BENDS: [number, number][] = [
  [-1300, 180], [-950, 235], [-600, 170], [-250, 235], [95, 168], [350, 238], [620, 172],
  [850, 240], [1130, 165], [1480, 240], [1850, 170], [2200, 235], [2550, 170], [2900, 230],
]

/** A smooth road through every bend, level at each one. */
const ROAD = BENDS.map(([x, y], index) => {
  if (index === 0) return `M${x} ${y}`
  const [fromX, fromY] = BENDS[index - 1]
  const middle = (fromX + x) / 2
  return `C${middle} ${fromY} ${middle} ${y} ${x} ${y}`
}).join("")

/** The letters the road passes in front of: T, a, the second f, c, l and w. The cuts fall in the gaps between letters. */
const IN_FRONT = [
  { from: -1300, to: 168 },
  { from: 287, to: 459 },
  { from: 576, to: 695 },
  { from: 764, to: 937 },
  { from: 1120, to: 1194 },
  { from: 1371, to: 2900 },
]

type Vehicle = "car" | "auto" | "bus"
const LENGTH: Record<Vehicle, number> = { car: 32, auto: 24, bus: 70 }

/** Who is on the road: how far along it (in units), which way, and in what paint. */
const TRAFFIC: { at: number; way: "right" | "left"; kind: Vehicle; paint: string }[] = [
  { at: 240, way: "right", kind: "car", paint: "#d9d2c2" },
  { at: 520, way: "left", kind: "bus", paint: "#2f56c9" },
  { at: 850, way: "right", kind: "auto", paint: "#efe3c6" },
  { at: 1110, way: "right", kind: "car", paint: "#aab1bd" },
  { at: 1215, way: "left", kind: "car", paint: "#f2f0eb" },
  { at: 1420, way: "right", kind: "bus", paint: "#2f56c9" },
  { at: 1530, way: "left", kind: "auto", paint: "#efe3c6" },
  { at: 1735, way: "right", kind: "car", paint: "#f2f0eb" },
  { at: 1800, way: "left", kind: "car", paint: "#aab1bd" },
  { at: 2040, way: "right", kind: "auto", paint: "#efe3c6" },
  { at: 2225, way: "left", kind: "car", paint: "#d9d2c2" },
  { at: 2270, way: "right", kind: "car", paint: "#8d97aa" },
  { at: 2560, way: "left", kind: "bus", paint: "#2f56c9" },
  { at: 2850, way: "right", kind: "car", paint: "#f2f0eb" },
  { at: 2925, way: "left", kind: "car", paint: "#8d97aa" },
  { at: 3150, way: "right", kind: "auto", paint: "#efe3c6" },
  { at: 3400, way: "left", kind: "car", paint: "#d9d2c2" },
  { at: 3700, way: "right", kind: "car", paint: "#aab1bd" },
  { at: 4000, way: "left", kind: "bus", paint: "#2f56c9" },
]

/** One vehicle from above, facing right, in the left half of the road. */
function FromAbove({ at, way, kind, paint }: (typeof TRAFFIC)[number]) {
  const length = LENGTH[kind]
  return (
    <g style={{ offsetPath: `path("${ROAD}")`, offsetDistance: `${at}px`, offsetRotate: way === "right" ? "auto" : "auto 180deg" }}>
      <rect x={-length / 2} y="-17" width={length} height="14" rx={kind === "bus" ? 3 : 5} fill={paint} />
      {/* an auto's dark canopy, a bus's white band, a car's two windows */}
      {kind === "auto" && <rect x="-9" y="-16" width="15" height="12" rx="3" fill="#2a2c33" />}
      {kind === "bus" && <rect x={-length / 2 + 6} y="-11" width={length - 18} height="2" fill="#ffffff" opacity="0.75" />}
      {kind === "bus" && <rect x={length / 2 - 7} y="-15.5" width="4" height="11" rx="1" fill="#dfe7f5" />}
      {kind === "car" && <rect x="4" y="-15.5" width="5" height="11" rx="1.5" fill="#2c3646" opacity="0.85" />}
      {kind === "car" && <rect x="-11" y="-15" width="4" height="10" rx="1.5" fill="#2c3646" opacity="0.85" />}
    </g>
  )
}

/** The logo's signal head in place of the dot of the "i", which is its post. */
function Signal() {
  return (
    <g>
      <rect x="709" y="50" width="38" height="78" rx="11" fill="#1c1c1f" />
      {LAMPS.map((lamp, index) => (
        <circle key={lamp.color} cx="728" cy={66 + index * 23} r="8.5" fill={lamp.color} />
      ))}
    </g>
  )
}

export function RoadWordmark() {
  const road = (
    <>
      <path d={ROAD} stroke="#3a3d45" strokeWidth="40" />
      <path d={ROAD} stroke="#f1ede4" strokeOpacity="0.75" strokeWidth="2.5" strokeDasharray="16 14" />
      {TRAFFIC.map((vehicle) => (
        <FromAbove key={vehicle.at} {...vehicle} />
      ))}
    </>
  )
  // its own layer (will-change): otherwise Windows smooths the letters for a white page, which leaves coloured edges on the road
  return (
    <svg viewBox="10 46 1586 222" fill="none" className="block w-full overflow-visible will-change-transform select-none" aria-hidden>
      <clipPath id="road-in-front">
        {IN_FRONT.map(({ from, to }) => (
          <rect key={from} x={from} y="0" width={to - from} height="320" />
        ))}
      </clipPath>
      {road}
      <text y="300" fontSize="320" fontWeight="600" letterSpacing="-3" textLength={LETTERS_WIDTH} className="fill-secondary-hover">
        Traff&#305;cFlow
      </text>
      <g clipPath="url(#road-in-front)">{road}</g>
      <Signal />
    </svg>
  )
}
