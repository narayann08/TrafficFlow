/**
 * city-summary.tsx: the top strip of the Live page: city-wide flow, weather and
 * the worst junction right now. Every number comes from GET /api/traffic/live.
 */

import Link from "next/link"
import { CloudSun } from "lucide-react"
import { LevelBadge } from "@/components/traffic/level-badge"
import { formatIstTime, formatNumber, formatPercent, formatSpeed } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveResponse } from "@/lib/types"
import { describeWeather } from "@/lib/weather"

function WeatherText({ weather }: { weather: LiveResponse["weather"] }) {
  if (!weather) return <span>Weather not available</span>
  const rain = weather.rain_mm > 0 ? `${formatNumber(weather.rain_mm)} mm rain` : "no rain"
  return (
    <span>
      {formatNumber(weather.temperature_c)}°C, {describeWeather(weather.weather_code)}, {rain}
    </span>
  )
}

export function CitySummary({ live }: { live: LiveResponse }) {
  const { city, weather, hotspots, updated_at: updatedAt } = live
  // The list is sorted worst first; skip stale readings so "right now" is true.
  const worst = hotspots.find((hotspot) => !hotspot.is_stale)

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="font-display text-3xl tracking-wide sm:text-4xl">{city.name} now</h1>
          {city.average_ratio != null && city.level ? (
            <span className="flex items-center gap-2">
              <span className="text-lg font-semibold">{formatPercent(city.average_ratio)} of free-flow speed</span>
              <LevelBadge level={city.level} />
            </span>
          ) : (
            <span className="text-amber-400">No fresh readings right now</span>
          )}
        </div>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CloudSun className="size-4" aria-hidden />
          <WeatherText weather={weather} />
        </p>
      </div>
      <div className="mt-3 flex flex-col gap-1 text-sm text-muted-foreground sm:flex-row sm:justify-between">
        {worst ? (
          <p>
            Worst right now:{" "}
            <Link href={`/hotspots/${worst.id}`} className="font-medium text-foreground hover:underline">
              {worst.name}
            </Link>{" "}
            ({LEVELS[worst.level].label}, {formatSpeed(worst.current_speed_kmph)})
          </p>
        ) : (
          <p>No junction has a fresh reading.</p>
        )}
        <p>
          {city.hotspots_reporting} of {hotspots.length} junctions reporting
          {updatedAt && ` · data from ${formatIstTime(updatedAt)} IST`}
        </p>
      </div>
    </section>
  )
}
