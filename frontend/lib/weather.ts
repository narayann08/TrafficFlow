/**
 * weather.ts: turns Open-Meteo's WMO weather code into a short description.
 *
 * Why it exists: the live page shows "27°C, partly cloudy" instead of "code 2".
 * Codes: https://open-meteo.com/en/docs (section "WMO Weather interpretation codes").
 */

const WEATHER_GROUPS: { maxCode: number; description: string }[] = [
  // checked from top to bottom; the first group whose maxCode is >= the code wins
  { maxCode: 0, description: "Clear sky" },
  { maxCode: 2, description: "Partly cloudy" },
  { maxCode: 3, description: "Overcast" },
  { maxCode: 48, description: "Fog" },
  { maxCode: 57, description: "Drizzle" },
  { maxCode: 67, description: "Rain" },
  { maxCode: 77, description: "Snow" },
  { maxCode: 82, description: "Rain showers" },
  { maxCode: 86, description: "Snow showers" },
  { maxCode: 99, description: "Thunderstorm" },
]

/** WMO code -> "partly cloudy". Unknown or negative codes give "Unknown weather". */
export function describeWeather(weatherCode: number): string {
  if (!Number.isFinite(weatherCode) || weatherCode < 0) return "Unknown weather"
  const group = WEATHER_GROUPS.find((candidate) => weatherCode <= candidate.maxCode)
  return group?.description ?? "Unknown weather"
}
