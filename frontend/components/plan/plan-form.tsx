"use client"

/**
 * plan-form.tsx: the trip planner's choices: up to 3 junctions on the route,
 * the day (today + 6), and the window to leave in (IST, 30-minute steps).
 */

import { ChevronDown } from "lucide-react"
import { JunctionPicker } from "@/components/plan/junction-picker"
import { Segmented } from "@/components/ui/segmented"
import { MAX_ROUTE_JUNCTIONS, type PlanChoice } from "@/hooks/use-plan-choice"
import { addDays, dayChipLabel, FORECAST_DAYS } from "@/lib/dates"
import type { LiveHotspot } from "@/lib/types"

const SLOT_TIMES = Array.from({ length: 48 }, (_, slot) => `${String(Math.floor(slot / 2)).padStart(2, "0")}:${slot % 2 ? "30" : "00"}`)
const END_TIMES = [...SLOT_TIMES.slice(1), "24:00"]

function Step({ number, title, id, children }: { number: number; title: string; id: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <p id={id} className="flex items-baseline gap-3 text-sm font-medium">
        <span className="readout text-[12px] text-muted-foreground">{String(number).padStart(2, "0")}</span>
        {title}
      </p>
      {children}
    </div>
  )
}

function TimeSelect({ id, label, value, times, onChange }: { id: string; label: string; value: string; times: string[]; onChange: (time: string) => void }) {
  return (
    <div className="relative flex-1">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className="field readout appearance-none pr-9">
        {times.map((time) => (
          <option key={time} value={time}>
            {time}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} aria-hidden />
    </div>
  )
}

export function PlanForm({
  junctions,
  choice,
  onChange,
  today,
  dayOffset,
  onDayChange,
  startsLater,
  hasPassed,
}: {
  junctions: Pick<LiveHotspot, "id" | "name" | "area">[]
  choice: PlanChoice
  onChange: (choice: PlanChoice) => void
  today: string
  dayOffset: number
  onDayChange: (offset: number) => void
  /** Set when today's window is cut short because its first half hours have passed. */
  startsLater: string | null
  /** True when all of today's window has passed. */
  hasPassed: boolean
}) {
  const known = new Set(junctions.map((junction) => junction.id))
  const chosen = choice.ids.filter((id) => known.has(id))
  const days = Array.from({ length: FORECAST_DAYS }, (_, day) => ({ value: day, label: dayChipLabel(addDays(today, day), today) }))

  const setFrom = (from: string) => {
    // keep the window valid: "to" moves along if it would end up before "from"
    const to = choice.to > from ? choice.to : END_TIMES[SLOT_TIMES.indexOf(from)]
    onChange({ ...choice, from, to })
  }

  return (
    <section className="panel space-y-5 p-5 sm:p-6" aria-label="Your trip">
      <Step number={1} title={`Junctions on your route, up to ${MAX_ROUTE_JUNCTIONS}`} id="plan-route">
        <JunctionPicker
          junctions={junctions}
          chosen={chosen}
          max={MAX_ROUTE_JUNCTIONS}
          onChange={(ids) => onChange({ ...choice, ids })}
          labelId="plan-route"
        />
      </Step>

      <Step number={2} title="Day" id="plan-day">
        <Segmented label="Day" options={days} value={dayOffset} onChange={onDayChange} size="sm" />
      </Step>

      <Step number={3} title="Leave between, IST" id="plan-window">
        <div className="flex items-center gap-3" role="group" aria-labelledby="plan-window">
          <TimeSelect id="plan-from" label="Earliest" value={choice.from} times={SLOT_TIMES} onChange={setFrom} />
          <span className="text-[13px] text-muted-foreground">and</span>
          <TimeSelect
            id="plan-to"
            label="Latest"
            value={choice.to}
            times={END_TIMES.filter((time) => time > choice.from)}
            onChange={(to) => onChange({ ...choice, to })}
          />
        </div>
        {hasPassed && <p className="text-[13px] text-warning">This window has passed for today. Choose later times or another day.</p>}
        {startsLater && (
          <p className="text-[13px] text-muted-foreground">
            Earlier times today have passed, so this starts at <span className="readout text-foreground">{startsLater}</span>
          </p>
        )}
      </Step>
    </section>
  )
}
