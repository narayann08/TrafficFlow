"use client"

/**
 * live-stage.tsx: the live map on the home page, framed as an Indian road guide
 * sign: road-sign blue with a white inset border, and a junction diagram whose two
 * arms point to West and East Ahmedabad with their live level. Inside the sign
 * sits the working tool: search, the map, the junction list (starred first, then
 * slowest first or A to Z) and today's city curve against a usual day.
 * Data: GET /api/traffic/live (passed in) and GET /api/traffic/city/day (useCityDay).
 */

import { useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import { CityDayChart } from "@/components/charts/city-day-chart"
import { TrafficMap } from "@/components/map/traffic-map"
import { HotspotList, type ListOrder } from "@/components/traffic/hotspot-list"
import { JunctionSearch } from "@/components/traffic/junction-search"
import { Lamp, LevelTag } from "@/components/ui/lamp"
import { Skeleton } from "@/components/ui/skeleton"
import { useCityDay } from "@/hooks/use-api"
import { useCountUp } from "@/hooks/use-count-up"
import { useNowIst } from "@/hooks/use-now-ist"
import { useStarred } from "@/hooks/use-starred"
import { cityVsUsual, FIRM_USUAL_DAYS, usualBasis } from "@/lib/city-day"
import { clock, formatIstTime, formatNumber, formatPercent } from "@/lib/format"
import { LEVELS, levelOf } from "@/lib/levels"
import { matchesSearch } from "@/lib/search"
import type { CityDayResponse, Level, LiveHotspot, LiveResponse } from "@/lib/types"
import { weekdayName } from "@/lib/usual"
import { cn } from "@/lib/utils"
import { describeWeather } from "@/lib/weather"

/* ---- The sign: which side of the Sabarmati each junction is on ---- */

// The river, straightened: from Vasna barrage in the south to Subhash Bridge in the north.
const RIVER_SOUTH = { lat: 22.99, lon: 72.565 }
const RIVER_NORTH = { lat: 23.07, lon: 72.585 }

function isWestOfRiver(hotspot: LiveHotspot): boolean {
  const along = (hotspot.lat - RIVER_SOUTH.lat) / (RIVER_NORTH.lat - RIVER_SOUTH.lat)
  return hotspot.lon < RIVER_SOUTH.lon + along * (RIVER_NORTH.lon - RIVER_SOUTH.lon)
}

interface Side {
  name: string
  count: number
  ratio: number | null // mean of the fresh readings on this side
  level: Level | null
}

function sideOf(name: string, hotspots: LiveHotspot[]): Side {
  const fresh = hotspots.filter((hotspot) => !hotspot.is_stale)
  const ratio = fresh.length > 0 ? fresh.reduce((sum, hotspot) => sum + hotspot.congestion_ratio, 0) / fresh.length : null
  return { name, count: hotspots.length, ratio, level: ratio == null ? null : levelOf(ratio) }
}

function Arrowhead({ side }: { side: "left" | "right" }) {
  return (
    <svg viewBox="0 0 22 30" className="h-[22px] w-auto shrink-0 sm:h-[30px]" aria-hidden>
      <path d={side === "left" ? "M0 15 22 0v30z" : "M22 15 0 0v30z"} fill="currentColor" />
    </svg>
  )
}

function SideLabel({ side, align }: { side: Side; align: "left" | "right" }) {
  return (
    <div className={cn("sign-label min-w-0", align === "right" && "text-right")}>
      <p className="text-[17px] leading-tight font-bold tracking-[-0.01em] sm:text-[24px]">{side.name}</p>
      <p className={cn("readout mt-1 flex items-center gap-2 text-[13px] text-white/85 sm:text-[15px]", align === "right" && "justify-end")}>
        {side.level && side.ratio != null ? (
          <>
            <Lamp level={side.level} className="size-2.5" />
            <span>
              {LEVELS[side.level].label}, {formatPercent(side.ratio)}
              <span className="max-sm:hidden"> across {side.count} junctions</span>
            </span>
          </>
        ) : (
          <span>No fresh readings</span>
        )}
      </p>
    </div>
  )
}

/**
 * A T-junction drawn the way guide signs draw them: a stem rising from the map
 * window into a crossbar with an arrowhead at each end, a destination under each arm.
 */
function SignDiagram({ hotspots }: { hotspots: LiveHotspot[] }) {
  const west = sideOf("West Ahmedabad", hotspots.filter(isWestOfRiver))
  const east = sideOf("East Ahmedabad", hotspots.filter((hotspot) => !isWestOfRiver(hotspot)))
  return (
    <div className="relative px-3 pt-6 pb-5 sm:px-6 sm:pt-9 sm:pb-7 lg:px-8">
      <div className="flex items-center text-white" aria-hidden>
        <span className="sign-draw-fade">
          <Arrowhead side="left" />
        </span>
        <span className="sign-draw-bar -mx-px h-[9px] flex-1 bg-current sm:h-3" />
        <span className="sign-draw-fade">
          <Arrowhead side="right" />
        </span>
      </div>
      {/* the stem: from the crossbar's middle (top padding + half an arrowhead) down to the window */}
      <span className="sign-draw-stem absolute top-[35px] bottom-0 left-1/2 w-[9px] -translate-x-1/2 bg-white sm:top-[51px] sm:w-3" aria-hidden />
      <div className="mt-3 grid grid-cols-2 gap-8 sm:mt-4 sm:gap-24">
        <SideLabel side={west} align="left" />
        <SideLabel side={east} align="right" />
      </div>
    </div>
  )
}

/* ---- The window: what the city is doing, and every junction ---- */

/** "About the same as last Monday at 12:30 pm." / "6 points slower than a usual Monday at 12:30 pm." */
function VersusUsual({ day }: { day: CityDayResponse | undefined }) {
  const comparison = day ? cityVsUsual(day) : null
  if (!day || !comparison) return null
  const weekday = weekdayName(day.day_of_week)
  const usualDay = `${day.usual_days < FIRM_USUAL_DAYS ? "last" : "a usual"} ${weekday} at ${clock(comparison.time)}`
  if (comparison.tone === "usual") return <>About the same as {usualDay}.</>
  return (
    <>
      <span className="font-semibold" style={{ color: comparison.tone === "slower" ? "var(--level-high)" : "var(--level-low)" }}>
        {comparison.points} points {comparison.tone}
      </span>{" "}
      than {usualDay}.
    </>
  )
}

function Stat({ label, value, note }: { label: string; value: React.ReactNode; note: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] text-muted-foreground">{label}</dt>
      <dd className="figure readout mt-1.5 text-[24px] whitespace-nowrap sm:text-[28px]">{value}</dd>
      <dd className="mt-1 text-[12px] leading-4 text-muted-foreground">{note}</dd>
    </div>
  )
}

function Stats({ live }: { live: LiveResponse }) {
  const { city, weather, hotspots } = live
  const flow = useCountUp((city.average_ratio ?? 0) * 100)
  const hasFlow = city.average_ratio != null && city.level != null
  const slow = hotspots.filter((hotspot) => hotspot.level === "high" || hotspot.level === "heavy").length
  return (
    <dl className="grid grid-cols-3 gap-4 lg:grid-cols-1 lg:content-start lg:gap-5">
      <Stat label="City flow" value={hasFlow ? formatPercent(flow / 100) : "n/a"} note={hasFlow ? "of empty-road speed" : "no fresh readings"} />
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

/** What the dashed line rests on: "The dashed line is only 1 earlier Monday so far." */
function Caveat({ day, weekday }: { day: CityDayResponse; weekday: string }) {
  const notes = [
    day.usual_days === 0
      ? `The usual ${weekday} line appears after a week of readings.`
      : day.usual_days < FIRM_USUAL_DAYS
        ? `The dashed line is only ${usualBasis(day.usual_days, weekday)} so far.`
        : `The dashed line averages ${usualBasis(day.usual_days, weekday)}.`,
    day.special_day ? `Today is ${day.special_day}, so it may differ from the usual.` : "",
  ].filter(Boolean)
  return <p className="text-[12px] leading-5 text-muted-foreground">{notes.join(" ")}</p>
}

function CityToday() {
  const { data, error, mutate } = useCityDay()
  const now = useNowIst()
  const nowMinute = now ? Number(now.slice(0, 2)) * 60 + Number(now.slice(3)) : null
  const weekday = data ? weekdayName(data.day_of_week) : ""
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold">Today across the city</h3>
        {data && <Legend weekday={weekday} usualDays={data.usual_days} />}
      </div>
      {error && !data ? (
        <div className="flex h-[176px] flex-col items-center justify-center gap-3 rounded-[8px] bg-muted px-6 text-center text-[13px] text-muted-foreground">
          <p>Today&apos;s city curve couldn&apos;t load. The live map and list are unaffected.</p>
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
      {data && <Caveat day={data} weekday={weekday} />}
    </div>
  )
}

function LiveWindow({ live }: { live: LiveResponse }) {
  const router = useRouter()
  const { data: day } = useCityDay()
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [order, setOrder] = useState<ListOrder>("slowest")
  const { starredIds } = useStarred()
  const isSearching = query.trim() !== ""

  // starred junctions first; both groups keep the chosen order (the API sends slowest first)
  const matches = useMemo(() => {
    const found = live.hotspots.filter((hotspot) => matchesSearch(hotspot, query))
    if (order === "az") found.sort((a, b) => a.name.localeCompare(b.name))
    const isStarred = (hotspot: LiveHotspot) => starredIds.includes(hotspot.id)
    return [...found.filter(isStarred), ...found.filter((hotspot) => !isStarred(hotspot))]
  }, [live.hotspots, query, starredIds, order])

  function openFirstMatch() {
    if (matches.length > 0) router.push(`/hotspots/${matches[0].id}`)
  }

  return (
    <div className="live-window relative overflow-hidden rounded-[14px] bg-card text-foreground sm:rounded-[16px]">
      <div className="flex flex-col gap-3 border-b border-border px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-[16px] font-semibold">{live.city.name} right now</h2>
            {live.city.level && <LevelTag level={live.city.level} />}
          </div>
          <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">
            {live.updated_at ? <span className="readout">{formatIstTime(live.updated_at)} reading. </span> : null}
            <VersusUsual day={day} />
          </p>
        </div>
        <JunctionSearch query={query} onQueryChange={setQuery} onOpenFirst={openFirstMatch} matchCount={matches.length} totalCount={live.hotspots.length} />
      </div>

      {/* phones: map, list, city curve; searching puts the list first, above the keyboard.
          Desktop: map over the city curve on the left, the list down the right. */}
      <div className="grid lg:h-[720px] lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[minmax(0,1fr)_auto] lg:[grid-template-areas:'map_list''city_list']">
        <div className={cn("h-[340px] sm:h-[400px] lg:h-auto lg:[grid-area:map]", isSearching && "max-lg:order-2")}>
          <TrafficMap hotspots={matches} focusedId={focusedId} onFocusChange={setFocusedId} />
        </div>
        <div
          className={cn(
            "flex min-h-0 flex-col border-border lg:border-l lg:[grid-area:list] [&>section]:min-h-0 [&>section]:flex-1",
            isSearching ? "max-lg:order-1 max-lg:border-b" : "max-lg:order-2 max-lg:border-t",
          )}
        >
          <HotspotList
            hotspots={live.hotspots}
            matches={matches}
            order={order}
            onOrderChange={setOrder}
            isSearching={isSearching}
            focusedId={focusedId}
            onFocusChange={setFocusedId}
          />
        </div>
        <div className="grid gap-6 border-t border-border bg-background/50 p-4 max-lg:order-3 sm:p-5 lg:grid-cols-[150px_minmax(0,1fr)] lg:gap-8 lg:[grid-area:city]">
          <Stats live={live} />
          <CityToday />
        </div>
      </div>
    </div>
  )
}

export function LiveStage({ live }: { live: LiveResponse }) {
  return (
    <section id="live-map" aria-label={`Live map of ${live.city.name}'s junctions`} className="stage-width scroll-mt-16">
      <div className="sign px-2.5 pb-2.5 sm:px-6 sm:pb-6 lg:px-10 lg:pb-10">
        <SignDiagram hotspots={live.hotspots} />
        <LiveWindow live={live} />
      </div>
    </section>
  )
}
