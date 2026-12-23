"use client"

/**
 * plan-form.tsx: the trip planner's three questions, asked in plain words:
 * which junctions the trip passes (up to 3), which day (today + 6), and when the
 * visitor could leave. The window has presets for the usual trips (morning,
 * midday, evening, whole day) and two selects for anything else, all in
 * 30-minute steps, Indian time. Today, presets that are over are greyed out as "passed".
 */

import { ChevronDown } from "lucide-react"
import { JunctionPicker } from "@/components/plan/junction-picker"
import { TripEnds } from "@/components/plan/trip-ends"
import { Segmented } from "@/components/ui/segmented"
import { MAX_ROUTE_JUNCTIONS, type PlanChoice } from "@/hooks/use-plan-choice"
import { addDays, dayChipLabel, FORECAST_DAYS } from "@/lib/dates"
import { clock, clockRange } from "@/lib/format"
import type { LiveHotspot } from "@/lib/types"
import { cn } from "@/lib/utils"

const SLOT_TIMES = Array.from({ length: 48 }, (_, slot) => `${String(Math.floor(slot / 2)).padStart(2, "0")}:${slot % 2 ? "30" : "00"}`)
const END_TIMES = [...SLOT_TIMES.slice(1), "24:00"]

const PRESETS = [
  { name: "Morning", from: "07:00", to: "11:00" },
  { name: "Midday", from: "11:00", to: "16:00" },
  { name: "Evening", from: "16:00", to: "21:00" },
  { name: "Whole day", from: "06:00", to: "22:00" },
]

function Question({ title, hint, id, children }: { title: string; hint?: string; id: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <div>
        <p id={id} className="font-semibold">
          {title}
        </p>
        {hint && <p className="mt-1 text-[13px] leading-5 text-muted-foreground">{hint}</p>}
      </div>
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
            {clock(time)}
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
  earliestToday,
}: {
  junctions: Pick<LiveHotspot, "id" | "name" | "name_gu" | "area" | "lat" | "lon">[]
  choice: PlanChoice
  onChange: (choice: PlanChoice) => void
  today: string
  dayOffset: number
  onDayChange: (offset: number) => void
  /** Set when today's window is cut short because its first half hours have passed. */
  startsLater: string | null
  /** True when all of today's window has passed. */
  hasPassed: boolean
  /** Today only: the first half hour you could still leave in ("18:30"); null on other days. */
  earliestToday: string | null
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
      <Question
        title="Which junctions will you pass?"
        hint={`Search by name or area. Add up to ${MAX_ROUTE_JUNCTIONS}, in the order you pass them: each is counted when you would reach it.`}
        id="plan-route"
      >
        <TripEnds junctions={junctions} max={MAX_ROUTE_JUNCTIONS} onFill={(ids) => onChange({ ...choice, ids })} />
        <JunctionPicker
          junctions={junctions}
          chosen={chosen}
          max={MAX_ROUTE_JUNCTIONS}
          onChange={(ids) => onChange({ ...choice, ids })}
          labelId="plan-route"
        />
      </Question>

      <Question title="Which day?" id="plan-day">
        <Segmented label="Day" options={days} value={dayOffset} onChange={onDayChange} size="sm" />
      </Question>

      <Question title="When could you leave?" hint="Pick a common window, or set the earliest and latest you could set off." id="plan-window">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Common windows">
          {PRESETS.map((preset) => {
            const isOn = preset.from === choice.from && preset.to === choice.to
            const isOver = earliestToday !== null && preset.to <= earliestToday
            return (
              <button
                key={preset.name}
                type="button"
                aria-pressed={isOn}
                disabled={isOver}
                onClick={() => onChange({ ...choice, from: preset.from, to: preset.to })}
                className={cn(
                  "flex flex-col items-start rounded-[8px] border px-3 py-2 text-left transition-colors duration-150",
                  isOver
                    ? "cursor-not-allowed border-dashed border-border bg-transparent text-muted-foreground"
                    : isOn
                      ? "border-accent bg-[color-mix(in_srgb,var(--accent)_8%,var(--card))] active:scale-[0.98]"
                      : "border-border-strong bg-card hover:bg-muted active:scale-[0.98]",
                )}
              >
                <span className="text-sm font-semibold">{preset.name}</span>
                <span className="readout text-[12px] text-muted-foreground">
                  {clockRange(preset.from, preset.to)}
                  {isOver && ", passed"}
                </span>
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-3" role="group" aria-labelledby="plan-window">
          <TimeSelect id="plan-from" label="Earliest" value={choice.from} times={SLOT_TIMES} onChange={setFrom} />
          <span className="text-[13px] text-muted-foreground">to</span>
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
            Earlier times today have passed, so this starts at <span className="font-semibold text-foreground">{clock(startsLater)}</span>
          </p>
        )}
      </Question>
    </section>
  )
}
