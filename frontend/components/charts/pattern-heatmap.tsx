"use client"

/**
 * pattern-heatmap.tsx: "typical week" grid, 7 days × 24 hours (IST), as plain CSS.
 * Free-flowing hours are a soft green, so the busy ones stand out in their level
 * colour. Cells built from fewer than 3 readings are hatched and outlined in their
 * colour instead of filled, because their average is unreliable (a lighter fill
 * would read as another level). The current hour is ringed. Populated cells are
 * real buttons so touch and keyboard visitors can inspect any hour.
 */

import { useEffect, useRef, useState } from "react"
import { Lamp } from "@/components/ui/lamp"
import { useNow } from "@/hooks/use-now"
import { clockHour, clockHourRange, formatPercent } from "@/lib/format"
import { LEVEL_ORDER, LEVELS } from "@/lib/levels"
import type { Level, PatternCell } from "@/lib/types"
import { istSlot, slotLabel } from "@/lib/usual"
import { cn } from "@/lib/utils"

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
const HOUR_TICKS = [0, 3, 6, 9, 12, 15, 18, 21]
export const MIN_RELIABLE_SAMPLES = 3
const FADE_PX = 36

function cellColour(level: Level): string {
  // low = quieter: a free road is the normal state and should not shout, but still reads as green
  return level === "low" ? "color-mix(in srgb, var(--lamp-low) 45%, var(--muted))" : LEVELS[level].fill
}

/** Filled when reliable; hatched and outlined in the same colour when built from too few readings. */
function cellStyle(level: Level, isThin: boolean): React.CSSProperties {
  const colour = cellColour(level)
  if (!isThin) return { backgroundColor: colour }
  return {
    backgroundImage: `repeating-linear-gradient(135deg, ${colour} 0 1.5px, transparent 1.5px 5px)`,
    // an outline, not a box-shadow: the ring that marks this hour is a box-shadow
    outline: `1.5px solid ${colour}`,
    outlineOffset: "-1.5px",
  }
}

const DAY_COL_PX = 40 // sticky day label column width (2.5rem)

function rightFadeMask(hasMoreRight: boolean): React.CSSProperties | undefined {
  if (!hasMoreRight) return undefined
  const mask = `linear-gradient(to right, black calc(100% - ${FADE_PX}px), transparent)`
  return { maskImage: mask, WebkitMaskImage: mask }
}

function readingCount(samples: number): string {
  return `${samples} ${samples === 1 ? "reading" : "readings"}`
}

export function PatternHeatmap({ cells }: { cells: PatternCell[] }) {
  const cellByKey = new Map(cells.map((cell) => [`${cell.day_of_week}-${cell.hour}`, cell]))
  const now = istSlot(useNow())
  const [hovered, setHovered] = useState<PatternCell | null>(null)
  const [selected, setSelected] = useState<PatternCell | null>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const hasAutoScrolled = useRef(false)
  const [hidden, setHidden] = useState({ left: false, right: false })

  function measureOverflow() {
    const scroller = scrollerRef.current
    if (!scroller) return
    const left = scroller.scrollLeft > 1
    const right = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1
    setHidden((was) => (was.left === left && was.right === right ? was : { left, right }))
  }

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    // On phones where the 24-hour row scrolls horizontally, open centred around the current hour.
    if (!hasAutoScrolled.current && scroller.scrollWidth > scroller.clientWidth) {
      hasAutoScrolled.current = true
      const hoursWidth = scroller.scrollWidth - DAY_COL_PX
      const hourCentre = ((now.hour + 0.5) / 24) * hoursWidth
      const target = Math.max(0, hourCentre - (scroller.clientWidth - DAY_COL_PX) / 2)
      scroller.scrollLeft = target
    }
    measureOverflow()
    const observer = new ResizeObserver(measureOverflow)
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [now.hour])

  const active = hovered ?? selected

  return (
    <div className="space-y-4">
      <div
        ref={scrollerRef}
        onScroll={measureOverflow}
        className="scrollbar-none overflow-x-auto pb-1"
        style={rightFadeMask(hidden.right)}
      >
        <div
          className="grid min-w-[690px] gap-[3px] sm:min-w-[560px]"
          style={{ gridTemplateColumns: "2.5rem repeat(24, minmax(0, 1fr))" }}
          onMouseLeave={() => setHovered(null)}
        >
          <div className={cn("sticky left-0 z-10 bg-card", hidden.left && "border-r border-border")} />
          {HOURS.map((hour) => (
            <div key={hour} className="whitespace-nowrap pb-1 text-[11px] text-muted-foreground">
              {HOUR_TICKS.includes(hour) ? clockHour(hour) : ""}
            </div>
          ))}
          {DAY_LABELS.map((dayLabel, day) => {
            const isWeekendStart = day === 5
            return (
              <div key={dayLabel} className="contents">
                <div
                  className={cn(
                    "sticky left-0 z-10 flex items-center bg-card pr-2 text-[12px]",
                    day === now.day ? "font-semibold text-foreground" : "text-muted-foreground",
                    hidden.left && "border-r border-border",
                    isWeekendStart && "mt-2",
                  )}
                >
                  {dayLabel}
                </div>
                {HOURS.map((hour) => {
                  const cell = cellByKey.get(`${day}-${hour}`)
                  const isNow = day === now.day && hour === now.hour
                  const isSelected = selected?.day_of_week === day && selected?.hour === hour
                  if (!cell) {
                    return (
                      <div
                        key={hour}
                        role="img"
                        aria-label={`${dayLabel} ${clockHourRange(hour)}, no data`}
                        title={`${dayLabel} ${clockHourRange(hour)}, no data`}
                        className={cn(
                          "h-6 rounded-[3px] bg-muted sm:h-7",
                          isWeekendStart && "mt-2",
                          isNow && "ring-2 ring-foreground ring-offset-1 ring-offset-card",
                        )}
                      />
                    )
                  }
                  const text = `${dayLabel} ${clockHourRange(hour)}, usually ${formatPercent(cell.average_ratio)}, ${LEVELS[cell.level].label}, ${readingCount(cell.samples)}`
                  return (
                    <button
                      key={hour}
                      type="button"
                      aria-label={text}
                      aria-pressed={isSelected}
                      title={text}
                      onMouseEnter={() => setHovered(cell)}
                      onFocus={() => setHovered(cell)}
                      onBlur={() => setHovered(null)}
                      onClick={() => {
                        const deselecting = selected?.day_of_week === day && selected?.hour === hour
                        setSelected(deselecting ? null : cell)
                        if (deselecting) setHovered(null)
                      }}
                      className={cn(
                        "h-6 rounded-[3px] transition-opacity duration-150 hover:opacity-80 sm:h-7",
                        isWeekendStart && "mt-2",
                        isNow && "ring-2 ring-foreground ring-offset-1 ring-offset-card",
                        isSelected && !isNow && "ring-2 ring-accent ring-offset-1 ring-offset-card",
                      )}
                      style={cellStyle(cell.level, cell.samples < MIN_RELIABLE_SAMPLES)}
                    />
                  )
                })}
              </div>
            )
          })}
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
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded-[3px]" style={cellStyle("high", true)} aria-hidden />
            Under {MIN_RELIABLE_SAMPLES} readings
          </li>
        </ul>
        <p className="min-h-4 text-soft" aria-live="polite">
          {active ? (
            <>
              <span className="font-medium text-foreground">{slotLabel(active)}:</span> usually{" "}
              <span className="readout font-medium text-foreground">{formatPercent(active.average_ratio)}</span> ({LEVELS[active.level].label.toLowerCase()}),{" "}
              {readingCount(active.samples)}
            </>
          ) : (
            <span className="text-muted-foreground">Ringed: this hour · select any square for details</span>
          )}
        </p>
      </div>
    </div>
  )
}
