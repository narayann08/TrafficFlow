"use client"

/**
 * city-board.tsx: the live summary beside the headline: city flow, weather and
 * reading time, the slowest junction's last 24 hours, the three slowest
 * junctions and the level mix. All of it is real data from the API.
 */

import Link from "next/link"
import { TrendChart } from "@/components/charts/trend-chart"
import { LevelBadge } from "@/components/traffic/level-badge"
import { LevelMix } from "@/components/traffic/level-mix"
import { SpeedBar } from "@/components/traffic/speed-bar"
import { useHistory } from "@/hooks/use-api"
import { useCountUp } from "@/hooks/use-count-up"
import { formatIstDay, formatIstTime, formatNumber, formatPercent } from "@/lib/format"
import type { LiveHotspot, LiveResponse } from "@/lib/types"
import { describeWeather } from "@/lib/weather"

const TREND_HOURS = 24
const TOP_COUNT = 3

function Figure({ label, value, note }: { label: string; value: string; note: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <dt className="text-xs text-muted-foreground sm:text-[13px]">{label}</dt>
      <dd className="figure text-2xl sm:text-[32px]">{value}</dd>
      <dd className="text-xs text-muted-foreground">{note}</dd>
    </div>
  )
}

function Figures({ live }: { live: LiveResponse }) {
  const { city, weather, updated_at: updatedAt } = live
  const flow = useCountUp(Math.round((city.average_ratio ?? 0) * 100))
  const hasFlow = city.average_ratio != null && city.level != null

  return (
    <dl className="grid grid-cols-3 gap-3 sm:gap-6">
      <Figure
        label="City flow"
        value={hasFlow ? `${Math.round(flow)}%` : "n/a"}
        note={hasFlow ? "of free-flow speed" : "no fresh readings"}
      />
      <Figure
        label="Weather"
        value={weather ? `${formatNumber(weather.temperature_c)}°` : "n/a"}
        note={
          weather
            ? `${describeWeather(weather.weather_code)}, ${weather.rain_mm > 0 ? `${formatNumber(weather.rain_mm)} mm rain` : "no rain"}`
            : "not available"
        }
      />
      <Figure
        label="Last reading"
        value={updatedAt ? formatIstTime(updatedAt) : "n/a"}
        note={updatedAt ? `IST, ${formatIstDay(updatedAt)}` : "no readings yet"}
      />
    </dl>
  )
}

function SlowestTrend({ hotspot }: { hotspot: LiveHotspot }) {
  const { data } = useHistory(hotspot.id, TREND_HOURS)
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-sm font-semibold">{hotspot.name}, last {TREND_HOURS} hours</h3>
        <p className="text-xs text-muted-foreground">% of free-flow speed</p>
      </div>
      {data && data.points.length > 1 ? (
        <TrendChart points={data.points} />
      ) : (
        <div className="grid h-37 place-items-center rounded-[10px] bg-muted text-xs text-muted-foreground">
          {data ? "Not enough readings yet" : "Loading readings…"}
        </div>
      )}
    </div>
  )
}

export function CityBoard({ live }: { live: LiveResponse }) {
  const { city, hotspots } = live
  return (
    <section className="panel panel-lift space-y-6 p-5 sm:p-7" aria-label="City summary">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">{city.name} right now</h2>
        {city.level ? <LevelBadge level={city.level} /> : null}
      </div>
      <Figures live={live} />
      <SlowestTrend hotspot={hotspots[0]} />
      <div className="grid gap-6 border-t border-border pt-6 sm:grid-cols-2">
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">Slowest junctions</h3>
          <ul className="space-y-3">
            {hotspots.slice(0, TOP_COUNT).map((hotspot) => (
              <li key={hotspot.id}>
                <Link href={`/hotspots/${hotspot.id}`} className="group block space-y-1.5">
                  <span className="flex justify-between gap-3 text-[13px]">
                    <span className="truncate group-hover:text-accent">{hotspot.name}</span>
                    <span className="readout text-muted-foreground">{formatPercent(hotspot.congestion_ratio)}</span>
                  </span>
                  <SpeedBar ratio={hotspot.congestion_ratio} level={hotspot.level} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">All {hotspots.length} junctions</h3>
          <LevelMix hotspots={hotspots} />
        </div>
      </div>
    </section>
  )
}
