/**
 * pattern-heatmap.tsx: "typical week" grid, 7 days × 24 hours (IST), as plain CSS.
 * Each cell has its level colour; worse congestion = stronger colour. Cells built
 * from fewer than 3 readings are faded because their average is unreliable.
 */

import { LEVEL_ORDER, LEVELS } from "@/lib/levels"
import { formatPercent } from "@/lib/format"
import type { PatternCell } from "@/lib/types"

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
const HOUR_TICKS = [0, 6, 12, 18]
export const MIN_RELIABLE_SAMPLES = 3
const MIN_OPACITY = 0.45 // a free-flowing hour is still visibly coloured
const FADED_FACTOR = 0.35

const GRID_STYLE = { gridTemplateColumns: "2.5rem repeat(24, minmax(0, 1fr))" }

function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`
}

/** Opacity from the ratio: 1.0 (empty road) is faint, 0.0 (standstill) is solid. */
function cellOpacity(cell: PatternCell): number {
  const opacity = MIN_OPACITY + (1 - MIN_OPACITY) * (1 - cell.average_ratio)
  return cell.samples < MIN_RELIABLE_SAMPLES ? opacity * FADED_FACTOR : opacity
}

function HeatmapCell({ day, hour, cell }: { day: number; hour: number; cell?: PatternCell }) {
  if (!cell) {
    const text = `${DAY_LABELS[day]} ${hourLabel(hour)} · no data`
    return <div className="h-5 rounded-[3px] bg-muted sm:h-6" title={text} aria-label={text} />
  }
  const text = `${DAY_LABELS[day]} ${hourLabel(hour)} · avg ${formatPercent(cell.average_ratio)} · ${LEVELS[cell.level].label} · ${cell.samples} samples`
  return (
    <div
      className="h-5 rounded-[3px] sm:h-6"
      style={{
        backgroundColor: LEVELS[cell.level].color,
        opacity: cellOpacity(cell),
      }}
      title={text}
      aria-label={text}
    />
  )
}

export function PatternHeatmap({ cells }: { cells: PatternCell[] }) {
  const cellByKey = new Map(cells.map((cell) => [`${cell.day_of_week}-${cell.hour}`, cell]))

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <div className="grid min-w-[480px] gap-[3px]" style={GRID_STYLE}>
          <div />
          {HOURS.map((hour) => (
            <div key={hour} className="readout text-[11px] text-muted-foreground">
              {HOUR_TICKS.includes(hour) ? hour : ""}
            </div>
          ))}
          {DAY_LABELS.map((dayLabel, day) => (
            <div key={dayLabel} className="contents">
              <div className="self-center text-xs text-muted-foreground">{dayLabel}</div>
              {HOURS.map((hour) => (
                <HeatmapCell key={hour} day={day} hour={hour} cell={cellByKey.get(`${day}-${hour}`)} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legend">
        {LEVEL_ORDER.map((level) => (
          <li key={level} className="flex items-center gap-1.5">
            <span className="size-3 rounded-[2px]" style={{ backgroundColor: LEVELS[level].color }} aria-hidden />
            {LEVELS[level].label}
          </li>
        ))}
        <li>Faded cells have fewer than {MIN_RELIABLE_SAMPLES} readings. Hours are in IST.</li>
      </ul>
    </div>
  )
}
