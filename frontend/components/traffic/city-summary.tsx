"use client"

/**
 * city-summary.tsx: a row of dashboard tiles under the live map: city-wide flow
 * (rolling readout), the level mix, the weather and the reading time.
 * Every number comes from GET /api/traffic/live.
 */

import { Clock, CloudSun, Gauge, Layers } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { LevelBadge } from "@/components/traffic/level-badge"
import { LevelMix } from "@/components/traffic/level-mix"
import { useCountUp } from "@/hooks/use-count-up"
import { formatIstDay, formatIstTime, formatNumber } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveResponse } from "@/lib/types"
import { cn } from "@/lib/utils"
import { describeWeather } from "@/lib/weather"

interface TileProps {
  icon: LucideIcon
  title: string
  iconColor?: string
  className?: string
  children: React.ReactNode
}

function Tile({ icon: Icon, title, iconColor = "var(--muted-foreground)", className, children }: TileProps) {
  return (
    <div className={cn("panel space-y-3 p-4 sm:p-5", className)}>
      <h3 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Icon className="size-4" style={{ color: iconColor }} aria-hidden />
        {title}
      </h3>
      {children}
    </div>
  )
}

function FlowReadout({ city }: { city: LiveResponse["city"] }) {
  const shown = useCountUp(Math.round((city.average_ratio ?? 0) * 100))
  if (city.average_ratio == null || !city.level) return <p className="font-medium text-warning">No fresh readings</p>
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <p className="readout text-4xl leading-none">
        {Math.round(shown)}
        <span className="text-xl text-muted-foreground">%</span>
      </p>
      <LevelBadge level={city.level} />
    </div>
  )
}

function WeatherText({ weather }: { weather: LiveResponse["weather"] }) {
  if (!weather) return <p className="text-sm text-muted-foreground">Weather not available</p>
  const rain = weather.rain_mm > 0 ? `${formatNumber(weather.rain_mm)} mm rain` : "no rain"
  return (
    <div>
      <p className="readout text-4xl leading-none">{formatNumber(weather.temperature_c)}°</p>
      <p className="mt-2 text-sm text-muted-foreground">
        {describeWeather(weather.weather_code)}, {rain}
      </p>
    </div>
  )
}

export function CitySummary({ live }: { live: LiveResponse }) {
  const { city, weather, hotspots, updated_at: updatedAt } = live
  return (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="City summary">
      <Tile icon={Gauge} title="City flow" iconColor={city.level ? LEVELS[city.level].color : undefined} className="col-span-2 sm:col-span-1">
        <FlowReadout city={city} />
        <p className="text-sm text-muted-foreground">
          {city.average_ratio == null
            ? "Shown again after the next reading arrives"
            : `of free-flow speed, ${city.hotspots_reporting} junctions`}
        </p>
      </Tile>
      <Tile icon={Layers} title="Junctions by level" iconColor="var(--level-normal)" className="col-span-2 sm:col-span-1">
        <LevelMix hotspots={hotspots} />
      </Tile>
      <Tile icon={CloudSun} title="Weather">
        <WeatherText weather={weather} />
      </Tile>
      <Tile icon={Clock} title="Readings from">
        {updatedAt ? (
          <div>
            <p className="readout text-4xl leading-none">{formatIstTime(updatedAt)}</p>
            <p className="mt-2 text-sm text-muted-foreground">IST, {formatIstDay(updatedAt)}</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No readings yet</p>
        )}
      </Tile>
    </section>
  )
}
