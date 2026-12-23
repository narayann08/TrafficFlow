"use client"

/**
 * city-scene.tsx: Ahmedabad drawn as a flat poster, for the home page's hero and a
 * few smaller pieces further down. The view is across the Sabarmati from the west
 * bank: the old city on the far bank (Teen Darwaza, the Jama Masjid's domes, the
 * two minarets of Sidi Bashir), newer towers behind, a bowstring bridge over the
 * river, and the riverfront road in front with a junction signal on its wall.
 *
 * The sky is painted for an hour of the day (dawn, morning, afternoon, evening, night). The hero
 * uses the hour in Ahmedabad now, and its road carries traffic as dense and as fast
 * as the city is moving (Road). Scene colours stay clear of the four level colours,
 * which only ever mean congestion; the signal's lit lamp is the one exception.
 */

import { useId, useMemo } from "react"
import { LEVELS } from "@/lib/levels"
import type { Level } from "@/lib/types"
import { cn } from "@/lib/utils"

/* ---- The hour ---- */

export type Phase = "dawn" | "morning" | "afternoon" | "evening" | "night"

/** "18:24" (India time) to the sky to paint. Before the clock is known, it's afternoon. */
export function phaseAt(time: string | null): Phase {
  if (!time) return "afternoon"
  const minute = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
  if (minute >= 6 * 60 && minute < 7 * 60 + 30) return "dawn"
  if (minute >= 7 * 60 + 30 && minute < 12 * 60) return "morning"
  if (minute >= 12 * 60 && minute < 17 * 60 + 15) return "afternoon"
  if (minute >= 17 * 60 + 15 && minute < 19 * 60) return "evening"
  return "night"
}

interface Palette {
  sky: [string, string, string] // top, middle, horizon
  ink: string // headline on the sky
  inkSoft: string
  sun: string // the sun, or the moon at night
  cloud: string
  far: string // newer towers behind the old city
  lit: string // lit windows and lamps at night; unlit lamps by day
  stone: string // the old city's sandstone
  stoneShade: string // its arches and openings
  tree: string
  bank: string
  river: string
  ripple: string
  bridge: string
  wall: string // the riverfront wall
  wallTop: string
  road: string
  roadLine: string
  ground: string // the pavement the live map stands on
  post: string // sign posts
}

const PALETTES: Record<Phase, Palette> = {
  dawn: {
    sky: ["#aebfdc", "#e2ccd2", "#f5dcc3"],
    ink: "#1c1a22",
    inkSoft: "#46424d",
    sun: "#fff0d2",
    cloud: "#fbf3ec",
    far: "#c6bfc8",
    lit: "#8f8794",
    stone: "#d2ae88",
    stoneShade: "#a9825f",
    tree: "#a19c86",
    bank: "#bfa88d",
    river: "#cfc3c8",
    ripple: "#f3e4d8",
    bridge: "#6d6876",
    wall: "#d3c4b1",
    wallTop: "#e6dacb",
    road: "#3b3c43",
    roadLine: "#ece6dc",
    ground: "#ddd2c4",
    post: "#8a8f9c",
  },
  morning: {
    sky: ["#a6d0ea", "#d3e8ef", "#fcecd0"],
    ink: "#15171c",
    inkSoft: "#3d434d",
    sun: "#ffe9ac",
    cloud: "#fffdf8",
    far: "#c0d3dc",
    lit: "#8a9aa8",
    stone: "#e4c697",
    stoneShade: "#bf9d6e",
    tree: "#9fb188",
    bank: "#cfb991",
    river: "#a3c8d8",
    ripple: "#f3ecda",
    bridge: "#5b6d80",
    wall: "#dcd0ba",
    wallTop: "#f1e8d6",
    road: "#3b3d44",
    roadLine: "#f1ede4",
    ground: "#e0d6c3",
    post: "#8a92a0",
  },
  afternoon: {
    sky: ["#9ccbea", "#c3e2f3", "#e5f2f8"],
    ink: "#15171c",
    inkSoft: "#3d434d",
    sun: "#fff3d0",
    cloud: "#ffffff",
    far: "#b2cde0",
    lit: "#7d93a8",
    stone: "#dcbf92",
    stoneShade: "#b7976b",
    tree: "#95a888",
    bank: "#c9b48e",
    river: "#86b4d4",
    ripple: "#cfe5f2",
    bridge: "#55687f",
    wall: "#d6cdbb",
    wallTop: "#ebe4d6",
    road: "#3a3d45",
    roadLine: "#f1ede4",
    ground: "#dcd5c6",
    post: "#8a92a0",
  },
  evening: {
    sky: ["#e7a983", "#f2c79c", "#f9e0bc"],
    ink: "#1d1714",
    inkSoft: "#4a3d36",
    sun: "#fff1cf",
    cloud: "#fbe6cf",
    far: "#d9a98c",
    lit: "#a67a63",
    stone: "#b98366",
    stoneShade: "#8f5f47",
    tree: "#8e8063",
    bank: "#b08d70",
    river: "#e3b08e",
    ripple: "#fbe2c3",
    bridge: "#62463f",
    wall: "#d2b49a",
    wallTop: "#e6cfb8",
    road: "#3a3333",
    roadLine: "#efe2d2",
    ground: "#dcc6ae",
    post: "#7f7470",
  },
  night: {
    sky: ["#0e1830", "#18284a", "#283b63"],
    ink: "#f3f4f8",
    inkSoft: "#c3c9d8",
    sun: "#f3ecd6",
    cloud: "#2c3d63",
    far: "#22335a",
    lit: "#f2d48c",
    stone: "#1d2a4b",
    stoneShade: "#131d38",
    tree: "#17233f",
    bank: "#1a2644",
    river: "#1c2b4f",
    ripple: "#3d5289",
    bridge: "#0f1830",
    wall: "#29375b",
    wallTop: "#35446b",
    road: "#191c26",
    roadLine: "#7c8398",
    ground: "#1f2639",
    post: "#4b5571",
  },
}

/** The phase's colours as CSS variables, for the scene's container. */
export function sceneStyle(phase: Phase): React.CSSProperties {
  const palette = PALETTES[phase]
  const vars: Record<string, string> = {
    "--sky": `linear-gradient(180deg, ${palette.sky[0]}, ${palette.sky[1]} 58%, ${palette.sky[2]})`,
  }
  for (const [key, value] of Object.entries(palette)) {
    if (key === "sky") continue
    vars[`--scene-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`] = value
  }
  return vars as React.CSSProperties
}

/* ---- Small helpers ---- */

/** A fixed sequence of "random" numbers, so the same scene is drawn on every visit. */
function seeded(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/* ---- The sky: sun or moon, clouds, kites, stars ---- */

/** An Indian fighter kite (patang): a diamond in two colours, a small tail, and its string. */
function Kite({ colours, className }: { colours: [string, string]; className?: string }) {
  return (
    <svg viewBox="0 0 60 240" className={cn("overflow-visible", className)} aria-hidden>
      <path d="M30 60 Q24 150 -40 240" fill="none" stroke="var(--scene-ink)" strokeOpacity="0.28" strokeWidth="1" />
      <path d="M30 0 52 26 30 60 8 26z" fill={colours[0]} />
      <path d="M30 0 52 26 30 60z" fill={colours[1]} />
      <path d="M30 0v60M8 26h44" stroke="rgb(0 0 0 / 0.22)" strokeWidth="1" />
      <path d="M30 58 24 70h12z" fill={colours[0]} />
    </svg>
  )
}

function Cloud({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 44" className={className} aria-hidden>
      <g fill="var(--scene-cloud)">
        <circle cx="30" cy="26" r="14" />
        <circle cx="52" cy="18" r="18" />
        <circle cx="74" cy="26" r="12" />
        <rect x="14" y="26" width="74" height="14" rx="7" />
      </g>
    </svg>
  )
}

function Moon({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <mask id={id}>
        <rect width="40" height="40" fill="white" />
        <circle cx="27" cy="15" r="15" fill="black" />
      </mask>
      <circle cx="20" cy="20" r="18" fill="var(--scene-sun)" mask={`url(#${id})`} />
    </svg>
  )
}

const STARS = (() => {
  const random = seeded(11)
  return Array.from({ length: 46 }, () => ({ left: random() * 100, top: random() * 62, size: random() < 0.2 ? 3 : 2, dim: random() < 0.5 }))
})()

/** `clearOfText`: on phones, where the words fill the width, only the stars above them show. */
function Star({ star, clearOfText }: { star: (typeof STARS)[number]; clearOfText?: boolean }) {
  return (
    <span
      className={cn("absolute rounded-full bg-white", clearOfText && star.top > 10 && "max-sm:hidden")}
      style={{ left: `${star.left}%`, top: `${star.top}%`, width: star.size, height: star.size, opacity: star.dim ? 0.45 : 0.85 }}
    />
  )
}

// Where the sun sits: low on the left at dawn, up beside the cloud in the morning, high on
// the right in the afternoon, low there in the evening.
// On phones the headline fills the width, so it waits in the top corner above it.
const SUN_PHONE = "max-sm:top-4 max-sm:right-5 max-sm:left-auto max-sm:size-10"
const SUN_HERO: Record<Phase, string> = {
  dawn: `top-[58%] left-[6%] size-20 ${SUN_PHONE}`,
  morning: `top-[17%] left-[8%] size-[76px] ${SUN_PHONE}`,
  afternoon: `top-[7%] right-[8%] size-[72px] ${SUN_PHONE}`,
  evening: `top-[46%] right-[9%] size-24 ${SUN_PHONE}`,
  night: "",
}
const SUN_CARD: Record<Phase, string> = { dawn: "bottom-16 left-8 size-12", morning: "top-7 left-[68px] size-10", afternoon: "top-5 right-6 size-10", evening: "top-10 right-8 size-14", night: "" }

/**
 * What hangs in the sky. `size="hero"` places things in the margins around the
 * centred headline; `size="banner"` keeps the top-left corner clear for a breadcrumb
 * and the middle for a sign; `size="card"` is the sparser version for small scenes.
 */
export function SkyDecor({ phase, size = "hero" }: { phase: Phase; size?: "hero" | "banner" | "card" }) {
  const hero = size !== "card" // the hero's sun, moon and stars
  const night = phase === "night"
  if (size === "banner") {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {night && STARS.map((star, index) => <Star key={index} star={star} />)}
        {night ? (
          <Moon className="absolute top-4 right-5 size-9 sm:top-[7%] sm:right-[8%] sm:size-14" />
        ) : (
          <>
            <span className={cn("absolute rounded-full bg-[var(--scene-sun)]", SUN_HERO[phase])} />
            {/* only beside the sign, where there is sky to spare */}
            <Cloud className="absolute top-[22%] left-[3%] w-28 opacity-90 max-lg:hidden" />
            <Cloud className="absolute top-[36%] right-[2%] w-24 opacity-70 max-lg:hidden" />
            <Kite colours={["#e0457b", "#f6f1e7"]} className="absolute top-[42%] left-[11%] w-9 -rotate-12 max-lg:hidden" />
          </>
        )}
      </div>
    )
  }
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {night &&
        STARS.slice(0, hero ? STARS.length : 14).map((star, index) => <Star key={index} star={star} clearOfText={hero} />)}

      {night ? (
        <Moon className={hero ? "absolute top-4 right-5 size-9 sm:top-[7%] sm:right-[8%] sm:size-14" : "absolute top-5 right-6 size-8"} />
      ) : (
        <span className={cn("absolute rounded-full bg-[var(--scene-sun)]", (hero ? SUN_HERO : SUN_CARD)[phase])} />
      )}

      {!night && (
        <>
          <Cloud className={hero ? "absolute top-5 left-4 w-20 opacity-90 sm:top-[10%] sm:left-[3%] sm:w-36" : "absolute top-4 left-4 w-20 opacity-90"} />
          {hero && <Cloud className="absolute top-[30%] right-[2%] w-28 opacity-70 max-sm:hidden" />}
          {hero ? (
            <>
              <Kite colours={["#e0457b", "#f6f1e7"]} className="absolute top-[34%] left-[9%] w-11 -rotate-12 max-sm:hidden" />
              <Kite colours={["#1f4ac9", "#ffffff"]} className="absolute top-[44%] right-[17%] w-9 rotate-[9deg] max-sm:hidden" />
            </>
          ) : (
            (phase === "morning" || phase === "afternoon") && <Kite colours={["#e0457b", "#f6f1e7"]} className="absolute top-8 left-[38%] w-6 -rotate-12" />
          )}
        </>
      )}
    </div>
  )
}

/* ---- The far bank, the river and the riverfront ---- */

// Newer towers behind the old city: [x, width, height], standing on the far bank (y = 170).
const TOWERS: [number, number, number][] = [
  [0, 46, 70], [50, 30, 96], [84, 52, 58], [140, 36, 118], [180, 60, 74], [244, 28, 92], [300, 40, 52],
  [470, 34, 80], [508, 22, 60], [770, 44, 84], [818, 30, 112], [852, 56, 66], [912, 26, 96], [942, 40, 58],
  [1100, 36, 70], [1140, 48, 104], [1192, 30, 78], [1226, 58, 128], [1288, 34, 86], [1326, 44, 64],
  [1374, 30, 110], [1408, 62, 74], [1474, 36, 96], [1514, 40, 60], [1558, 42, 88],
]

const BANK = 170 // the far bank's ground line in the skyline's own units (1600 x 240)

/** Lit windows at night: a few per tower, always the same ones. */
const WINDOWS = (() => {
  const random = seeded(5)
  const lit: { x: number; y: number }[] = []
  for (const [x, width, height] of TOWERS) {
    for (let y = BANK - height + 8; y < BANK - 10; y += 11) {
      for (let column = x + 5; column < x + width - 6; column += 8) {
        if (random() < 0.16) lit.push({ x: column, y })
      }
    }
  }
  return lit
})()

const RIPPLES = (() => {
  const random = seeded(3)
  return Array.from({ length: 26 }, () => ({ x: random() * 1580, y: 180 + random() * 30, width: 14 + random() * 40 }))
})()

/** A pointed arch, bottom-centred at (cx, bottom). */
function arch(cx: number, bottom: number, width: number, height: number): string {
  const half = width / 2
  const spring = bottom - height + half * 0.9
  return `M${cx - half} ${bottom}V${spring}Q${cx - half} ${bottom - height + 4} ${cx} ${bottom - height}Q${cx + half} ${bottom - height + 4} ${cx + half} ${spring}V${bottom}z`
}

/** A bowstring span from x0 to x1 over a deck at deckY, rising `rise` at its middle. */
function Span({ x0, x1, deckY, rise }: { x0: number; x1: number; deckY: number; rise: number }) {
  const control = deckY - rise * 2
  const hangers = [0.2, 0.35, 0.5, 0.65, 0.8].map((t) => ({ x: x0 + t * (x1 - x0), y: deckY - 2 * t * (1 - t) * rise * 2 }))
  return (
    <g stroke="var(--scene-bridge)" fill="none">
      <path d={`M${x0} ${deckY}Q${(x0 + x1) / 2} ${control} ${x1} ${deckY}`} strokeWidth="4" />
      {hangers.map((hanger) => (
        <path key={hanger.x} d={`M${hanger.x} ${hanger.y}V${deckY}`} strokeWidth="1.5" />
      ))}
    </g>
  )
}

/** The junction signal on the riverfront wall, its lamp lit for the city's level. */
function WallSignal({ level }: { level: Level | null }) {
  const lit = level ? { heavy: 0, high: 0, normal: 1, low: 2 }[level] : null
  return (
    <g>
      <rect x="868" y="186" width="4" height="30" fill="var(--scene-post)" />
      <rect x="862" y="148" width="16" height="40" rx="4" fill="#1c1c1f" />
      {[0, 1, 2].map((lamp) => (
        <circle key={lamp} cx="870" cy={157 + lamp * 11} r="3.8" fill={lit === lamp && level ? LEVELS[level].fill : "#3a3a40"} />
      ))}
    </g>
  )
}

/**
 * The skyline band, 1600 x 240 units: towers, the old city, trees, the river and
 * its bridge, and the riverfront wall. It fills its box from the bottom and crops
 * its sides on narrow screens, keeping the old city in the middle.
 */
export function Skyline({ level, night, signal = true, className }: { level?: Level | null; night?: boolean; signal?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 1600 240" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      {/* newer towers */}
      <g fill="var(--scene-far)">
        {TOWERS.map(([x, width, height]) => (
          <rect key={x} x={x} y={BANK - height} width={width} height={height} />
        ))}
      </g>
      {night && (
        <g fill="var(--scene-lit)">
          {WINDOWS.map((window) => (
            <rect key={`${window.x}-${window.y}`} x={window.x} y={window.y} width="3" height="4" />
          ))}
        </g>
      )}

      {/* Teen Darwaza: the triple gateway, its parapet and three pointed arches */}
      <g fill="var(--scene-stone)">
        <rect x="330" y="118" width="170" height="52" />
        <rect x="326" y="112" width="178" height="7" />
        {Array.from({ length: 15 }, (_, index) => (
          <rect key={index} x={330 + index * 12} y="106" width="6" height="6" />
        ))}
      </g>
      <g fill="var(--scene-stone-shade)">
        <path d={arch(365, BANK, 32, 38)} />
        <path d={arch(415, BANK, 36, 42)} />
        <path d={arch(465, BANK, 32, 38)} />
        <rect x="330" y="124" width="170" height="3" />
      </g>

      {/* the Jama Masjid: prayer hall, a large central dome and two smaller ones */}
      <g fill="var(--scene-stone)">
        <rect x="560" y="138" width="200" height="32" />
        <rect x="640" y="126" width="40" height="12" />
        <path d="M640 126Q640 98 660 92Q680 98 680 126z" />
        <rect x="659" y="82" width="2" height="11" />
        <rect x="586" y="130" width="28" height="8" />
        <path d="M586 130Q586 112 600 108Q614 112 614 130z" />
        <rect x="706" y="130" width="28" height="8" />
        <path d="M706 130Q706 112 720 108Q734 112 734 130z" />
      </g>
      <g fill="var(--scene-stone-shade)">
        {[592, 620, 700, 728].map((cx) => (
          <path key={cx} d={arch(cx, BANK, 14, 20)} />
        ))}
        <path d={arch(660, BANK, 24, 28)} />
      </g>

      {/* Sidi Bashir's two minarets on their gateway */}
      <g fill="var(--scene-stone)">
        <rect x="998" y="138" width="76" height="32" />
        {[1000, 1060].map((x) => (
          <g key={x}>
            <path d={`M${x} ${BANK}H${x + 12}L${x + 11} 58H${x + 1}z`} />
            {[82, 106, 128].map((y) => (
              <rect key={y} x={x - 3} y={y} width="18" height="4" />
            ))}
            <path d={`M${x - 1} 58Q${x + 6} 42 ${x + 13} 58z`} />
            <rect x={x + 5} y="36" width="2" height="8" />
          </g>
        ))}
      </g>
      <path d={arch(1036, BANK, 22, 26)} fill="var(--scene-stone-shade)" />

      {/* neem trees along the far bank */}
      <g fill="var(--scene-tree)">
        {[
          [286, 14], [304, 10], [520, 12], [538, 9], [776, 16], [952, 12], [970, 9], [1088, 13], [1300, 15], [1318, 10], [1460, 12], [120, 13], [138, 9],
        ].map(([x, r]) => (
          <g key={x}>
            <circle cx={x} cy={BANK - r} r={r} />
            <circle cx={x + r * 0.8} cy={BANK - r * 0.7} r={r * 0.75} />
          </g>
        ))}
      </g>

      {/* the bank, the river and its ripples */}
      <rect x="0" y={BANK - 2} width="1600" height="6" fill="var(--scene-bank)" />
      <rect x="0" y={BANK + 4} width="1600" height="44" fill="var(--scene-river)" />
      <g fill="var(--scene-ripple)">
        {RIPPLES.map((ripple) => (
          <rect key={ripple.x} x={ripple.x} y={ripple.y} width={ripple.width} height="2" rx="1" />
        ))}
      </g>

      {/* a bowstring bridge, running off the right edge */}
      <rect x="1150" y="186" width="450" height="6" fill="var(--scene-bridge)" />
      {[1150, 1270, 1390, 1510].map((x) => (
        <rect key={x} x={x} y="192" width="8" height="24" fill="var(--scene-bridge)" />
      ))}
      <Span x0={1154} x1={1270} deckY={186} rise={14} />
      <Span x0={1274} x1={1390} deckY={186} rise={14} />
      <Span x0={1394} x1={1510} deckY={186} rise={14} />
      <Span x0={1514} x1={1630} deckY={186} rise={14} />

      {/* the riverfront wall, its railing and lamps */}
      <rect x="0" y="216" width="1600" height="24" fill="var(--scene-wall)" />
      <rect x="0" y="216" width="1600" height="3" fill="var(--scene-wall-top)" />
      <rect x="0" y="208" width="1600" height="2" fill="var(--scene-post)" opacity="0.7" />
      <g fill="var(--scene-post)" opacity="0.7">
        {Array.from({ length: 67 }, (_, index) => (
          <rect key={index} x={index * 24} y="208" width="2" height="8" />
        ))}
      </g>
      {[80, 400, 720, 1040, 1360].map((x) => (
        <g key={x}>
          <rect x={x} y="190" width="2" height="26" fill="var(--scene-post)" />
          <circle cx={x + 1} cy="189" r="3" fill="var(--scene-lit)" />
        </g>
      ))}

      {signal && <WallSignal level={level ?? null} />}
    </svg>
  )
}

/* ---- The road ---- */

type Kind = "auto" | "car" | "scooter" | "bus"

const WIDTH: Record<Kind, number> = { auto: 40, car: 46, scooter: 26, bus: 110 }
// Light enough to stand out on the asphalt at every hour.
const CAR_PAINT = ["#f2f0eb", "#aab1bd", "#2f56c9", "#8d97aa", "#d9d2c2"]
const SHIRTS = ["#f2f0eb", "#2f56c9", "#c9b48e", "#e6d9bf"]
const LANE = 1600 // one repeat of a lane, in px; the track holds two
const WHEEL = "#1b1c20"
const HEADLIGHT = "#fff6dc"

/* Every vehicle is drawn facing right; a lane going left mirrors it (Vehicle). */

function Wheels({ at, cy, r }: { at: number[]; cy: number; r: number }) {
  return (
    <>
      {at.map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={cy} r={r} fill={WHEEL} />
          <circle cx={cx} cy={cy} r={r * 0.35} fill="#9aa0ab" />
        </g>
      ))}
    </>
  )
}

/** An auto-rickshaw: a dark canopy over a pale body, open at the side. */
function Auto() {
  return (
    <svg viewBox="0 0 40 24" width="40" height="24">
      <path d="M2 12V7c0-3 2-5 5-5h17c4 0 6 3 9 10z" fill="#2a2c33" />
      <path d="M2 12h31c3.5 0 6 2 6 4.5V18H1v-5c0-.6.4-1 1-1z" fill="#efe3c6" />
      <rect x="6" y="5" width="12" height="7" rx="1" fill="#151619" opacity="0.55" />
      <path d="M21 5h3.5c2 0 3.5 3 5 7H21z" fill="#151619" opacity="0.55" />
      <rect x="36.5" y="13.5" width="2.5" height="2.5" rx="1" fill={HEADLIGHT} />
      <Wheels at={[8, 33]} cy={19.5} r={3.8} />
    </svg>
  )
}

function Car({ paint }: { paint: string }) {
  return (
    <svg viewBox="0 0 46 22" width="46" height="22">
      <path d="M44 13c0-2-1-3-3-3l-6-1-5-5.5C29 2.5 28 2 26.5 2H15c-2 0-3 .6-4 1.6L6 9c-3 .4-5 1.5-5 4v3h43z" fill={paint} />
      <path d="M28.5 4H21v5h11.5zM19 4h-4.5c-.8 0-1.5.3-2 .9L9 9h10z" fill="#2c3646" opacity="0.85" />
      <rect x="41.5" y="11" width="2.5" height="2" rx="1" fill={HEADLIGHT} />
      <Wheels at={[10, 35]} cy={17} r={4} />
    </svg>
  )
}

function Scooter({ paint, shirt }: { paint: string; shirt: string }) {
  return (
    <svg viewBox="0 0 26 26" width="26" height="26">
      <circle cx="13" cy="4.5" r="3.2" fill="#1b1c20" />
      <path d="M10.5 8h4.5l1.5 7H9.5z" fill={shirt} />
      <path d="M15 9.5l4 3" stroke={shirt} strokeWidth="2" strokeLinecap="round" />
      <path d="M3 19c0-3.5 3-5 7-5h6l3-5h2l-2 6c2 1 4 2.5 4 4z" fill={paint} />
      <Wheels at={[5.5, 20.5]} cy={22} r={3.5} />
    </svg>
  )
}

/** A city bus in road-sign blue, a white band under its windows. */
function Bus() {
  return (
    <svg viewBox="0 0 110 30" width="110" height="30">
      <rect x="1" y="1" width="108" height="24" rx="4" fill="#1f4ac9" />
      {Array.from({ length: 7 }, (_, index) => (
        <rect key={index} x={8 + index * 13} y="5" width="10" height="8" rx="1.5" fill="#dfe7f5" />
      ))}
      <rect x="100" y="4" width="7" height="12" rx="1.5" fill="#dfe7f5" />
      <rect x="1" y="17" width="108" height="2" fill="#ffffff" opacity="0.75" />
      <rect x="20" y="6" width="7" height="17" fill="#173a9e" />
      <Wheels at={[20, 88]} cy={25} r={4.5} />
    </svg>
  )
}

interface Placed {
  kind: Kind
  x: number
  paint: string
  shirt: string
}

/**
 * Where the vehicles sit in one repeat of a lane. The closer the city is to an
 * empty road, the wider the gaps: at Jammed they're bumper to bumper.
 */
function laneLayout(seed: number, ratio: number): Placed[] {
  const random = seeded(seed)
  const free = clamp((ratio - 0.4) / 0.55, 0, 1)
  const meanGap = 6 + 170 * free * free
  const placed: Placed[] = []
  let x = random() * meanGap
  for (;;) {
    const roll = random()
    const kind: Kind = roll < 0.38 ? "auto" : roll < 0.7 ? "car" : roll < 0.95 ? "scooter" : "bus"
    if (x + WIDTH[kind] > LANE) break
    placed.push({ kind, x, paint: CAR_PAINT[Math.floor(random() * CAR_PAINT.length)], shirt: SHIRTS[Math.floor(random() * SHIRTS.length)] })
    x += WIDTH[kind] + meanGap * (0.4 + random() * 1.2)
  }
  return placed
}

function Vehicle({ placed, facingLeft }: { placed: Placed; facingLeft: boolean }) {
  return (
    <span className={cn("absolute bottom-0 block", facingLeft && "-scale-x-100")} style={{ left: placed.x }}>
      {placed.kind === "auto" && <Auto />}
      {placed.kind === "car" && <Car paint={placed.paint} />}
      {placed.kind === "scooter" && <Scooter paint={placed.paint} shirt={placed.shirt} />}
      {placed.kind === "bus" && <Bus />}
    </span>
  )
}

function Lane({ placed, direction, seconds, className }: { placed: Placed[]; direction: "left" | "right"; seconds: number | null; className: string }) {
  return (
    <div className={cn("absolute left-0", className)}>
      <div
        className="lane-track flex"
        data-direction={direction}
        data-moving={seconds != null}
        style={seconds != null ? ({ "--lane-seconds": `${seconds}s` } as React.CSSProperties) : undefined}
      >
        {[0, 1].map((repeat) => (
          <div key={repeat} className="relative h-[30px] shrink-0" style={{ width: LANE }}>
            {placed.map((vehicle) => (
              <Vehicle key={vehicle.x} placed={vehicle} facingLeft={direction === "left"} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * The riverfront road: one lane each way, keeping left as in India, so the traffic
 * nearest to us goes left and the far lane goes right. `ratio` (the city's speed against an
 * empty road) sets how close the vehicles are and, when `moving`, how fast they go:
 * a full lane crosses in 40 s at free flow and up to 2 minutes at a crawl.
 */
export function Road({ ratio, moving = true, className }: { ratio: number; moving?: boolean; className?: string }) {
  const near = useMemo(() => laneLayout(7, ratio), [ratio])
  const far = useMemo(() => laneLayout(19, ratio), [ratio])
  const seconds = moving ? Math.round(40 / clamp(ratio, 0.33, 1)) : null
  return (
    <div className={cn("relative h-12 overflow-hidden bg-[var(--scene-road)] sm:h-[60px]", className)} aria-hidden>
      <span className="road-dashes absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2" />
      <Lane placed={far} direction="right" seconds={seconds && Math.round(seconds * 1.1)} className="top-[2px] origin-top-left scale-[0.7] sm:scale-[0.86]" />
      <Lane placed={near} direction="left" seconds={seconds} className="bottom-[2px] origin-bottom-left scale-[0.8] sm:bottom-[3px] sm:scale-100" />
    </div>
  )
}

const STRIP = 200 // a road strip's width, in its own units
const STRIP_SCALE = 0.64
const HEIGHT: Record<Kind, number> = { auto: 24, car: 22, scooter: 26, bus: 30 }

/**
 * A short stretch of road with `count` vehicles evenly spread along it, for the
 * level scale: a couple of cars at free flow, nose to tail in a jam. Static, and
 * coloured like the daytime road.
 */
export function RoadStrip({ count, seed, className }: { count: number; seed: number; className?: string }) {
  const vehicles = useMemo(() => {
    const random = seeded(seed)
    const kinds: Kind[] = Array.from({ length: count }, () => {
      const roll = random()
      return roll < 0.45 ? "auto" : roll < 0.85 ? "car" : "scooter"
    })
    const length = kinds.reduce((sum, kind) => sum + WIDTH[kind], 0)
    const scale = Math.min(STRIP_SCALE, (STRIP - count * 2) / length) // a full jam still fits, two units apart
    const gap = (STRIP - length * scale) / count
    let x = gap / 2
    const placed = kinds.map((kind) => {
      const vehicle = { kind, x, paint: CAR_PAINT[Math.floor(random() * CAR_PAINT.length)], shirt: SHIRTS[Math.floor(random() * SHIRTS.length)] }
      x += WIDTH[kind] * scale + gap
      return vehicle
    })
    return { placed, scale }
  }, [count, seed])

  return (
    <svg viewBox={`0 0 ${STRIP} 28`} className={className} aria-hidden>
      <rect width={STRIP} height="28" rx="5" fill="#3a3d45" />
      <path d={`M4 25H${STRIP - 4}`} stroke="#f1ede4" strokeOpacity="0.4" strokeWidth="1" strokeDasharray="6 6" />
      {vehicles.placed.map((vehicle) => (
        <g key={vehicle.x} transform={`translate(${vehicle.x} ${23 - HEIGHT[vehicle.kind] * vehicles.scale}) scale(${vehicles.scale})`}>
          {vehicle.kind === "auto" && <Auto />}
          {vehicle.kind === "car" && <Car paint={vehicle.paint} />}
          {vehicle.kind === "scooter" && <Scooter paint={vehicle.paint} shirt={vehicle.shirt} />}
        </g>
      ))}
    </svg>
  )
}

/** A guide-sign arrow: a thick shaft and a broad head, pointing straight ahead. */
export function AheadArrow({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 120" className={className} aria-hidden>
      <path d="M40 0 80 46H54v74H26V46H0z" fill="currentColor" />
    </svg>
  )
}

/**
 * A small scene for a card: the sky for one hour with the skyline at its foot.
 * Children sit on top, inset from the top and left, so the scene frames them.
 */
export function MiniScene({ phase, children, className }: { phase: Phase; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("relative isolate overflow-hidden rounded-[12px] bg-[image:var(--sky)]", className)} style={sceneStyle(phase)}>
      <SkyDecor phase={phase} size="card" />
      <Skyline night={phase === "night"} signal={false} className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[88px] w-full" />
      {children}
    </div>
  )
}
