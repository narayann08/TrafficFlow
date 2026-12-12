"use client"

/**
 * speed-gauge.tsx: a 240° dial for one junction. The arc fills to
 * current ÷ free-flow speed in the level colour; small ticks mark where each
 * level starts (40 %, 60 %, 80 %). The current speed rolls up in the centre.
 */

import { useCountUp } from "@/hooks/use-count-up"
import { formatNumber, formatPercent } from "@/lib/format"
import { LEVEL_ORDER, LEVELS, type Level } from "@/lib/levels"

const SIZE = 220
const CENTRE = SIZE / 2
const RADIUS = 88
const SWEEP_DEG = 240
const START_DEG = 150 // the dial starts at about 8 o'clock and runs clockwise
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
const ARC_LENGTH = (CIRCUMFERENCE * SWEEP_DEG) / 360

/** Point on a circle around the centre, for a 0-1 position along the dial. */
function pointOnDial(position: number, radius: number): [number, number] {
  const radians = ((START_DEG + SWEEP_DEG * position) * Math.PI) / 180
  return [CENTRE + radius * Math.cos(radians), CENTRE + radius * Math.sin(radians)]
}

export function SpeedGauge({ speedKmph, ratio, level }: { speedKmph: number; ratio: number; level: Level }) {
  const { color } = LEVELS[level]
  const shownRatio = useCountUp(Math.min(1, Math.max(0, ratio)) * 1000) / 1000
  const shownSpeed = useCountUp(speedKmph)
  const thresholds = LEVEL_ORDER.map((name) => LEVELS[name].minRatio).filter((minRatio) => minRatio > 0)

  return (
    <div className="relative mx-auto -mb-[16%] aspect-square w-full max-w-[260px]" role="img" aria-label={`${formatNumber(speedKmph)} km/h, ${formatPercent(ratio)} of free-flow speed`}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full">
        <g transform={`rotate(${START_DEG} ${CENTRE} ${CENTRE})`} fill="none" strokeLinecap="round" strokeWidth="12">
          <circle cx={CENTRE} cy={CENTRE} r={RADIUS} stroke="var(--muted)" strokeDasharray={`${ARC_LENGTH} ${CIRCUMFERENCE}`} />
          <circle
            cx={CENTRE}
            cy={CENTRE}
            r={RADIUS}
            stroke={color}
            strokeDasharray={`${ARC_LENGTH * shownRatio} ${CIRCUMFERENCE}`}
          />
        </g>
        {thresholds.map((minRatio) => {
          const [x1, y1] = pointOnDial(minRatio, RADIUS + 12)
          const [x2, y2] = pointOnDial(minRatio, RADIUS + 19)
          return <line key={minRatio} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--border-strong)" strokeWidth="2" strokeLinecap="round" />
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="readout text-6xl leading-none">{Math.round(shownSpeed)}</span>
        <span className="mt-1 text-sm text-muted-foreground">km/h now</span>
        <span className="readout mt-3 text-sm font-medium" style={{ color }}>
          {formatPercent(ratio)}
        </span>
      </div>
    </div>
  )
}
