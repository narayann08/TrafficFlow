"use client"

/**
 * city-board.tsx: the live summary beside the headline: city flow, weather and
 * how many junctions are slow, the slowest junction's last 24 hours, the three
 * slowest junctions and the level mix. All of it is real data from the API.
 */

import { ArrowUpRight } from "lucide-react"
import Link from "next/link"
import { TrendChart } from "@/components/charts/trend-chart"
import { LevelMix } from "@/components/traffic/level-mix"
import { SpeedBar } from "@/components/traffic/speed-bar"
import { LevelTag } from "@/components/ui/lamp"
import { Skeleton } from "@/components/ui/skeleton"
import { useHistory } from "@/hooks/use-api"
import { useCountUp } from "@/hooks/use-count-up"
import { formatNumber, formatPercent } from "@/lib/format"
import type { LiveHotspot, LiveResponse } from "@/lib/types"
import { describeWeather } from "@/lib/weather"

const TREND_HOURS = 24
const TOP_COUNT = 3

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="min-w-0 px-4 first:pl-0 last:pr-0 sm:px-6">
      <dt className="text-[12px] text-muted-foreground">{label}</dt>
      <dd className="figure readout mt-2 text-[26px] sm:text-[30px]">{value}</dd>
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
      <Stat label="Slow or jammed" value={`${slow}/${hotspots.length}`} note="junctions under 60%" />
      <Stat
        label="Weather"
        value={weather ? `${formatNumber(weather.temperature_c)}°` : "n/a"}
        note={weather ? `${describeWeather(weather.weather_code)}, ${weather.rain_mm > 0 ? `${formatNumber(weather.rain_mm)} mm rain` : "dry"}` : "not available"}
      />
    </dl>
  )
}

function SlowestTrend({ hotspot }: { hotspot: LiveHotspot }) {
  const { data } = useHistory(hotspot.id, TREND_HOURS)
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <Link href={`/hotspots/${hotspot.id}`} className="group inline-flex min-w-0 items-center gap-1 text-sm font-medium">
          <span className="truncate">{hotspot.name}</span>
          <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" strokeWidth={1.75} aria-hidden />
        </Link>
        <p className="shrink-0 text-[12px] text-muted-foreground">Slowest now, last {TREND_HOURS} h</p>
      </div>
      {data && data.points.length > 1 ? (
        <TrendChart points={data.points} />
      ) : data ? (
        <div className="grid h-[184px] place-items-center rounded-[8px] bg-muted text-[13px] text-muted-foreground">Not enough readings yet</div>
      ) : (
        <Skeleton className="h-[184px] w-full" />
      )}
    </div>
  )
}

export function CityBoard({ live }: { live: LiveResponse }) {
  const { city, hotspots } = live
  return (
    <section className="panel overflow-hidden shadow-[var(--shadow-float)]" aria-label="City summary">
      <div className="flex h-12 items-center justify-between gap-3 border-b border-border px-5 sm:px-6">
        <h2 className="text-sm font-medium">{city.name} right now</h2>
        {city.level && <LevelTag level={city.level} description />}
      </div>
      <div className="space-y-6 p-5 sm:p-6">
        <Stats live={live} />
        <SlowestTrend hotspot={hotspots[0]} />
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
