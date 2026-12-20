"use client"

/**
 * plan-form.tsx: the trip planner's choices: up to 3 junctions on the route,
 * the day (today + 6), and the window to leave in (IST, 30-minute steps).
 */

import { X } from "lucide-react"
import { MAX_ROUTE_JUNCTIONS, type PlanChoice } from "@/hooks/use-plan-choice"
import { addDays, dayChipLabel, FORECAST_DAYS } from "@/lib/dates"
import type { LiveHotspot } from "@/lib/types"
import { cn } from "@/lib/utils"

const SLOT_TIMES = Array.from({ length: 48 }, (_, slot) => `${String(Math.floor(slot / 2)).padStart(2, "0")}:${slot % 2 ? "30" : "00"}`)
const END_TIMES = [...SLOT_TIMES.slice(1), "24:00"]

const fieldClass = "h-11 rounded-[10px] border border-border-strong bg-card px-3 text-[15px] text-foreground"

function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="text-sm font-medium">
      {children}
    </label>
  )
}

export function PlanForm({
  junctions,
  choice,
  onChange,
  today,
  dayOffset,
  onDayChange,
}: {
  junctions: Pick<LiveHotspot, "id" | "name" | "area">[]
  choice: PlanChoice
  onChange: (choice: PlanChoice) => void
  today: string
  dayOffset: number
  onDayChange: (offset: number) => void
}) {
  const byId = new Map(junctions.map((junction) => [junction.id, junction]))
  const chosen = choice.ids.filter((id) => byId.has(id))
  const canAdd = chosen.length < MAX_ROUTE_JUNCTIONS
  const remaining = junctions.filter((junction) => !chosen.includes(junction.id))

  const setFrom = (from: string) => {
    // keep the window valid: "to" moves along if it would end up before "from"
    const to = choice.to > from ? choice.to : END_TIMES[SLOT_TIMES.indexOf(from)]
    onChange({ ...choice, from, to })
  }

  return (
    <section className="panel space-y-6 p-5 sm:p-6">
      <div className="space-y-2.5">
        <Label htmlFor="add-junction">Junctions on your route (up to {MAX_ROUTE_JUNCTIONS})</Label>
        {chosen.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {chosen.map((id) => (
              <li key={id} className="inline-flex items-center gap-1 rounded-full bg-secondary py-1 pl-3.5 pr-1 text-sm font-medium">
                {byId.get(id)?.name}
                <button
                  type="button"
                  onClick={() => onChange({ ...choice, ids: chosen.filter((other) => other !== id) })}
                  className="grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-secondary-hover hover:text-foreground"
                  aria-label={`Remove ${byId.get(id)?.name}`}
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <select
          id="add-junction"
          className={cn(fieldClass, "w-full sm:max-w-sm")}
          value=""
          disabled={!canAdd}
          onChange={(event) => event.target.value && onChange({ ...choice, ids: [...chosen, event.target.value] })}
        >
          <option value="">{canAdd ? "Add a junction…" : `${MAX_ROUTE_JUNCTIONS} junctions chosen`}</option>
          {remaining.map((junction) => (
            <option key={junction.id} value={junction.id}>
              {junction.name} ({junction.area})
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2.5">
        <p className="text-sm font-medium" id="plan-day">
          Day
        </p>
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="group" aria-labelledby="plan-day">
          {Array.from({ length: FORECAST_DAYS }, (_, day) => (
            <button
              key={day}
              type="button"
              aria-pressed={day === dayOffset}
              onClick={() => onDayChange(day)}
              className={cn(
                "whitespace-nowrap rounded-[10px] px-3 py-2 text-sm font-medium transition-colors",
                day === dayOffset ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {dayChipLabel(addDays(today, day), today)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-2.5">
          <Label htmlFor="plan-from">Leave between</Label>
          <select id="plan-from" className={fieldClass} value={choice.from} onChange={(event) => setFrom(event.target.value)}>
            {SLOT_TIMES.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </select>
        </div>
        <span className="pb-3 text-sm text-muted-foreground">and</span>
        <div className="grid gap-2.5">
          <Label htmlFor="plan-to">
            <span className="sr-only">Leave before</span>
          </Label>
          <select
            id="plan-to"
            className={fieldClass}
            value={choice.to}
            onChange={(event) => onChange({ ...choice, to: event.target.value })}
          >
            {END_TIMES.filter((time) => time > choice.from).map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </select>
        </div>
        <span className="pb-3 text-sm text-muted-foreground">IST</span>
      </div>
    </section>
  )
}
