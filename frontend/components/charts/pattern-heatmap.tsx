"use client"

/**
 * pattern-heatmap.tsx: "typical week" grid, 7 days × 24 hours (IST), as plain CSS.
 * Free-flowing hours stay quiet grey, so the busy ones stand out in their level
 * colour. Cells built from fewer than 3 readings are faded because their average
 * is unreliable. The current hour is outlined.
 */

import { useState } from "react"
import { Lamp } from "@/components/ui/lamp"
import { useNow } from "@/hooks/use-now"
import { formatPercent } from "@/lib/format"
import { LEVEL_ORDER, LEVELS } from "@/lib/levels"
import type { PatternCell } from "@/lib/types"
import { istSlot, slotLabel } from "@/lib/usual"
import { cn } from "@/lib/utils"

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
const HOUR_TICKS = [0, 3, 6, 9, 12, 15, 18, 21]
export const MIN_RELIABLE_SAMPLES = 3

const GRID_STYLE = { gridTemplateColumns: "2.25rem repeat(24, minmax(0, 1fr))" }

function cellColour(cell: PatternCell): string {
  // low = quiet: a free road is the normal state and should not shout
  return cell.level === "low" ? "color-mix(in srgb, var(--lamp-low) 22%, var(--muted))" : LEVELS[cell.level].fill
}

export function PatternHeatmap({ cells }: { cells: PatternCell[] }) {
  const cellByKey = new Map(cells.map((cell) => [`${cell.day_of_week}-${cell.hour}`, cell]))
  const now = istSlot(useNow())
  const [hovered, setHovered] = useState<PatternCell | null>(null)

  return (
    <div className="space-y-4">
      <div className="scrollbar-none overflow-x-auto">
        <div className="grid min-w-[560px] gap-[3px]" style={GRID_STYLE} onMouseLeave={() => setHovered(null)}>
          <div />
          {HOURS.map((hour) => (
            <div key={hour} className="readout pb-1 text-[11px] text-muted-foreground">
              {HOUR_TICKS.includes(hour) ? String(hour).padStart(2, "0") : ""}
            </div>
          ))}
          {DAY_LABELS.map((dayLabel, day) => (
            <div key={dayLabel} className="contents">
              <div className={cn("self-center text-[12px]", day === now.day ? "font-medium text-foreground" : "text-muted-foreground")}>{dayLabel}</div>
              {HOURS.map((hour) => {
                const cell = cellByKey.get(`${day}-${hour}`)
                const isNow = day === now.day && hour === now.hour
                const text = cell
                  ? `${dayLabel} ${String(hour).padStart(2, "0")}:00, usually ${formatPercent(cell.average_ratio)}, ${LEVELS[cell.level].label}, ${cell.samples} readings`
                  : `${dayLabel} ${String(hour).padStart(2, "0")}:00, no data`
                return (
                  <div
                    key={hour}
                    role="img"
                    aria-label={text}
                    title={text}
                    onMouseEnter={() => setHovered(cell ?? null)}
                    className={cn(
                      "h-6 rounded-[3px] transition-transform duration-150 hover:scale-110 sm:h-7",
                      !cell && "bg-muted",
                      isNow && "ring-2 ring-foreground ring-offset-1 ring-offset-card",
                    )}
                    style={
                      cell
                        ? { backgroundColor: cellColour(cell), opacity: cell.samples < MIN_RELIABLE_SAMPLES ? 0.35 : 1 }
                        : undefined
                    }
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[12px] text-muted-foreground">
        <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Legend">
          {LEVEL_ORDER.map((level) => (
            <li key={level} className="flex items-center gap-1.5">
              <Lamp level={level} />
              {LEVELS[level].label}
            </li>
          ))}
          <li>Faded: under {MIN_RELIABLE_SAMPLES} readings</li>
        </ul>
        <p className="readout min-h-4" aria-hidden>
          {hovered ? `${slotLabel(hovered)} · usually ${formatPercent(hovered.average_ratio)} · ${hovered.samples} readings` : "Outlined: this hour"}
        </p>
      </div>
    </div>
  )
}
