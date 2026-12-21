"use client"

/**
 * city-board.tsx: the live summary beside the headline: city flow, weather and
 * how many junctions are slow, today across the city against a usual day of the
 * same weekday, the three slowest junctions and the level mix. All of it is real data.
 */

import Link from "next/link"
import { CityDayChart } from "@/components/charts/city-day-chart"
import { LevelMix } from "@/components/traffic/level-mix"
import { SpeedBar } from "@/components/traffic/speed-bar"
import { LevelTag } from "@/components/ui/lamp"
import { Skeleton } from "@/components/ui/skeleton"
import { useCityDay } from "@/hooks/use-api"
import { useCountUp } from "@/hooks/use-count-up"
import { useNowIst } from "@/hooks/use-now-ist"
import { FIRM_USUAL_DAYS, usualBasis } from "@/lib/city-day"
import { formatIstTime, formatNumber, formatPercent } from "@/lib/format"
import type { LiveResponse } from "@/lib/types"
import { weekdayName } from "@/lib/usual"
import { describeWeather } from "@/lib/weather"

const TOP_COUNT = 3

function Stat({ label, value, note }: { label: string; value: React.ReactNode; note: string }) {
  return (
    <div className="min-w-0 px-2.5 first:pl-0 last:pr-0 sm:px-5">
      <dt className="text-[12px] text-muted-foreground">{label}</dt>
      <dd className="figure readout mt-2 text-[22px] whitespace-nowrap sm:text-[30px]">{value}</dd>
      <dd className="mt-1.5 text-[12px] leading-4 text-muted-foreground">{note}</dd>
    </div>
  )
}

function Stats({ live }: { live: LiveResponse }) {
  const { city, weather, hotspots } = live
  const flow = useCountUp((city.average_ratio ?? 0) * 100)
  const hasFlow = city.average_ratio != null && city.level != null
  const slow = hotspots.filter((hotspot) => hotspot.level === "high" || hotspot.level === "heavy").length

  return (
    <dl className="grid grid-cols-3 divide-x divide-border">
      <Stat label="City flow" value={hasFlow ? formatPercent(flow / 100) : "n/a"} note={hasFlow ? "of free-flow speed" : "no fresh readings"} />
      <Stat
        label="Slow or jammed"
        value={
          <>
            {slow}
            {/* the total small and unbroken, so a phone never wraps "5 of / 40" */}
            <span className="text-[13px] font-normal tracking-normal text-muted-foreground sm:text-[15px]">&nbsp;of&nbsp;{hotspots.length}</span>
          </>
        }
        note="junctions under 60%"
      />
      <Stat
        label="Weather"
        value={weather ? `${Math.round(weather.temperature_c)}°` : "n/a"}
        note={weather ? `${describeWeather(weather.weather_code)}, ${weather.rain_mm > 0 ? `${formatNumber(weather.rain_mm)}\u00a0mm rain` : "dry"}` : "not available"}
      />
    </dl>
  )
}

function Legend({ weekday, usualDays }: { weekday: string; usualDays: number }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
      <span className="inline-flex items-center gap-2">
        <span className="flex h-[3px] w-4 overflow-hidden rounded-full" aria-hidden>
          <span className="flex-1 bg-[var(--lamp-low)]" />
          <span className="flex-1 bg-[var(--lamp-normal)]" />
          <span className="flex-1 bg-[var(--lamp-high)]" />
        </span>
        Today
      </span>
      {usualDays > 0 && (
        <span className="inline-flex items-center gap-2">
          <span className="w-4 border-t-[1.5px] border-dashed border-muted-foreground" aria-hidden />
          {usualDays < FIRM_USUAL_DAYS ? `Last ${weekday}` : `Usual ${weekday}`}
        </span>
      )}
    </div>
  )
}

/** What the dashed line rests on, under the chart where it has room: "Only 1 earlier Sunday so far." */
function Caveat({ weekday, usualDays, specialDay }: { weekday: string; usualDays: number; specialDay: string | null }) {
  const notes = [
    usualDays === 0
      ? `The usual ${weekday} line appears after a week of readings.`
      : usualDays < FIRM_USUAL_DAYS
        ? `The dashed line is only ${usualBasis(usualDays, weekday)} so far.`
        : `The dashed line averages ${usualBasis(usualDays, weekday)}.`,
    specialDay ? `Today is ${specialDay}, so it may differ from the usual.` : "",
  ].filter(Boolean)
  return <p className="text-[12px] leading-5 text-muted-foreground">{notes.join(" ")}</p>
}

function CityToday() {
  const { data, error, mutate } = useCityDay()
  const now = useNowIst()
  const nowMinute = now ? Number(now.slice(0, 2)) * 60 + Number(now.slice(3)) : null
  const weekday = data ? weekdayName(data.day_of_week) : ""

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold">Today across the city</h3>
        {data && <Legend weekday={weekday} usualDays={data.usual_days} />}
      </div>
      {error && !data ? (
        <div className="flex h-[176px] flex-col items-center justify-center gap-3 rounded-[8px] bg-muted px-6 text-center text-[13px] text-muted-foreground">
          <p>Today&apos;s city curve couldn&apos;t load. The live numbers above are unaffected.</p>
          <button type="button" className="btn btn-secondary" onClick={() => mutate()}>
            Try again
          </button>
        </div>
      ) : !data ? (
        <Skeleton className="h-[176px] w-full" />
      ) : data.today.length === 0 && data.usual.length === 0 ? (
        <div className="grid h-[176px] place-items-center rounded-[8px] bg-muted text-[13px] text-muted-foreground">No readings yet today</div>
      ) : (
        <CityDayChart day={data} weekday={weekday} nowMinute={nowMinute} />
      )}
      {data && <Caveat weekday={weekday} usualDays={data.usual_days} specialDay={data.special_day} />}
    </div>
  )
}

export function CityBoard({ live }: { live: LiveResponse }) {
  const { city, hotspots } = live
  return (
    <section className="panel overflow-hidden shadow-[var(--shadow-float)]" aria-label="City summary">
      <div className="flex h-12 items-center justify-between gap-3 border-b border-border px-5 sm:px-6">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="truncate text-sm font-semibold">{city.name} right now</h2>
          {live.updated_at && <span className="readout shrink-0 text-[12px] text-muted-foreground">{formatIstTime(live.updated_at)}</span>}
        </div>
        {city.level && <LevelTag level={city.level} className="shrink-0" />}
      </div>
      <div className="space-y-6 p-5 sm:p-6">
        <Stats live={live} />
        <CityToday />
      </div>
      <div className="grid gap-6 border-t border-border bg-background/50 p-5 sm:grid-cols-2 sm:p-6">
        <div className="space-y-3">
          <h3 className="text-[12px] text-muted-foreground">Slowest junctions</h3>
          <ul className="space-y-3">
            {hotspots.slice(0, TOP_COUNT).map((hotspot) => (
              <li key={hotspot.id}>
                <Link href={`/hotspots/${hotspot.id}`} className="group block space-y-1.5">
                  <span className="flex justify-between gap-3 text-[13px]">
                    <span className="truncate transition-colors group-hover:text-accent">{hotspot.name}</span>
                    <span className="readout text-soft">{formatPercent(hotspot.congestion_ratio)}</span>
                  </span>
                  <SpeedBar ratio={hotspot.congestion_ratio} level={hotspot.level} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-3">
          <h3 className="text-[12px] text-muted-foreground">All {hotspots.length} junctions by level</h3>
          <LevelMix hotspots={hotspots} />
        </div>
      </div>
    </section>
  )
}
