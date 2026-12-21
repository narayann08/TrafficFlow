"use client"

/**
 * trip-ends.tsx: "From [area] to [area]": fills in the junctions on the way, so a
 * visitor can plan by place without knowing junction names. The guess (see
 * lib/route-guess.ts) lands in the junction list below, where it can be changed.
 */

import { ChevronDown } from "lucide-react"
import { useState } from "react"
import { areaCentres, junctionsOnTheWay } from "@/lib/route-guess"
import type { LiveHotspot } from "@/lib/types"
import { cn } from "@/lib/utils"

type Junction = Pick<LiveHotspot, "id" | "name" | "area" | "lat" | "lon">

function AreaSelect({ id, label, value, areas, onChange }: { id: string; label: string; value: string; areas: string[]; onChange: (area: string) => void }) {
  return (
    <div className="relative min-w-0 flex-1">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn("field appearance-none pr-9", value === "" && "text-muted-foreground")}
      >
        <option value="">{label}</option>
        {areas.map((area) => (
          <option key={area} value={area}>
            {area}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} aria-hidden />
    </div>
  )
}

export function TripEnds({ junctions, max, onFill }: { junctions: Junction[]; max: number; onFill: (ids: string[]) => void }) {
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [message, setMessage] = useState<{ tone: "done" | "none"; text: string } | null>(null)
  const centres = areaCentres(junctions)
  const areas = [...centres.keys()].sort((a, b) => a.localeCompare(b))
  const canFill = from !== "" && to !== "" && from !== to

  function fill() {
    const start = centres.get(from)
    const end = centres.get(to)
    if (!start || !end) return
    const ids = junctionsOnTheWay(junctions, start, end, max)
    if (ids.length === 0) {
      setMessage({ tone: "none", text: `No junction we read lies between ${from} and ${to}. Add junctions by name below instead.` })
      return
    }
    onFill(ids)
    setMessage({
      tone: "done",
      text: `Added ${ids.length === 1 ? "the junction" : `${ids.length} junctions`} between ${from} and ${to}, in order. They're picked from a straight line, so check they match your roads.`,
    })
  }

  return (
    <div className="space-y-2 rounded-[12px] bg-muted/60 p-3" role="group" aria-label="Fill in from where you're going">
      <p className="text-[13px] text-soft">Don&apos;t know the junction names? Pick where you&apos;re going.</p>
      <div className="flex flex-wrap items-center gap-2">
        <AreaSelect
          id="trip-from"
          label="From"
          value={from}
          areas={areas}
          onChange={(area) => {
            setFrom(area)
            setMessage(null)
          }}
        />
        <AreaSelect
          id="trip-to"
          label="To"
          value={to}
          areas={areas}
          onChange={(area) => {
            setTo(area)
            setMessage(null)
          }}
        />
        <button type="button" className="btn btn-secondary w-full sm:w-auto" onClick={fill} disabled={!canFill}>
          Fill in
        </button>
      </div>
      {from !== "" && from === to && <p className="text-[12px] text-muted-foreground">Choose two different areas</p>}
      {message && (
        <p role="status" className={message.tone === "none" ? "text-[12px] text-warning" : "text-[12px] text-muted-foreground"}>
          {message.text}
        </p>
      )}
    </div>
  )
}
