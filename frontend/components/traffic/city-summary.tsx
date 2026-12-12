/**
 * city-summary.tsx: the opening of the Live page: one plain sentence about the
 * whole city, the slowest junction, and the weather. Every number comes from
 * GET /api/traffic/live.
 */

import Link from "next/link"
import { LevelBadge } from "@/components/traffic/level-badge"
import { formatIstDay, formatIstTime, formatNumber, formatPercent, formatSpeed } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LiveResponse } from "@/lib/types"
import { describeWeather } from "@/lib/weather"

function Weather({ weather }: { weather: LiveResponse["weather"] }) {
  if (!weather) return <p className="text-sm text-muted-foreground">Weather not available</p>
  const rain = weather.rain_mm > 0 ? `${formatNumber(weather.rain_mm)} mm of rain` : "no rain"
  return (
    <div className="text-left md:text-right">
      <p className="text-4xl font-light tracking-tight">{formatNumber(weather.temperature_c)}°C</p>
      <p className="text-sm text-muted-foreground">
        {describeWeather(weather.weather_code)}, {rain}
      </p>
    </div>
  )
}

export function CitySummary({ live }: { live: LiveResponse }) {
  const { city, weather, hotspots, updated_at: updatedAt } = live
  // The list is sorted worst first; skip stale readings so "right now" is true.
  const slowest = hotspots.find((hotspot) => !hotspot.is_stale)
  const cityRatio = city.average_ratio
  const cityLevel = city.level

  return (
    <section className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl space-y-3">
        {updatedAt && (
          <p className="text-sm font-semibold text-muted-foreground">
            {formatIstDay(updatedAt)}, readings from {formatIstTime(updatedAt)}
          </p>
        )}
        <h1 className="text-4xl font-extrabold leading-[1.05] tracking-[-0.035em] text-balance sm:text-6xl">
          {cityLevel ? `${city.name} is ${LEVELS[cityLevel].cityPhrase}.` : `${city.name} has no fresh readings right now.`}
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          {cityRatio != null && (
            <>
              Traffic is moving at <strong className="text-foreground">{formatPercent(cityRatio)}</strong> of
              free-flow speed across {city.hotspots_reporting} of {hotspots.length} junctions.{" "}
            </>
          )}
          {slowest && (
            <>
              Slowest now is{" "}
              <Link href={`/hotspots/${slowest.id}`} className="font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">
                {slowest.name}
              </Link>{" "}
              at {formatSpeed(slowest.current_speed_kmph)} <LevelBadge level={slowest.level} className="align-middle" />
            </>
          )}
        </p>
      </div>
      <Weather weather={weather} />
    </section>
  )
}
