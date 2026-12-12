/**
 * weather.ts: turns Open-Meteo's WMO weather code into a short description.
 *
 * Why it exists: the live page shows "27°C, partly cloudy" instead of "code 2".
 * Codes: https://open-meteo.com/en/docs (section "WMO Weather interpretation codes").
 */

const WEATHER_GROUPS: { maxCode: number; description: string }[] = [
  // checked from top to bottom; the first group whose maxCode is >= the code wins
  { maxCode: 0, description: "clear sky" },
  { maxCode: 3, description: "partly cloudy" },
  { maxCode: 48, description: "fog" },
  { maxCode: 57, description: "drizzle" },
  { maxCode: 67, description: "rain" },
  { maxCode: 77, description: "snow" },
  { maxCode: 82, description: "rain showers" },
  { maxCode: 86, description: "snow showers" },
  { maxCode: 99, description: "thunderstorm" },
]

/** WMO code -> "partly cloudy". Unknown codes give "unknown weather". */
export function describeWeather(weatherCode: number): string {
  const group = WEATHER_GROUPS.find((candidate) => weatherCode <= candidate.maxCode)
  return group?.description ?? "unknown weather"
}
