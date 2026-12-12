/**
 * site-footer.tsx: team names and the REQUIRED data attributions + disclaimer
 * (TomTom terms, Open-Meteo CC BY 4.0, OpenStreetMap ODbL).
 */

import { MiniTrafficLightLogo } from "@/components/brand/traffic-light-logo"
import { TEAM } from "@/lib/site"

const TEAM_DOT_COLOURS = ["bg-red-600", "bg-yellow-500", "bg-green-500"]

const linkClass = "underline-offset-2 hover:text-foreground hover:underline"

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-border bg-card/30">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <MiniTrafficLightLogo />
            <span className="text-lg font-bold tracking-tight">TrafficFlow</span>
          </div>
          <ul className="flex gap-5 text-sm text-muted-foreground" aria-label="Team">
            {TEAM.map((member, index) => (
              <li key={member} className="flex items-center gap-2">
                <span className={`size-2 rounded-full ${TEAM_DOT_COLOURS[index]}`} aria-hidden />
                {member}
              </li>
            ))}
          </ul>
        </div>
        <p className="border-t border-border pt-6 text-xs leading-relaxed text-muted-foreground">
          Traffic data ©{" "}
          <a className={linkClass} href="https://www.tomtom.com" target="_blank" rel="noreferrer">
            TomTom
          </a>{" "}
          · Weather data by{" "}
          <a className={linkClass} href="https://open-meteo.com" target="_blank" rel="noreferrer">
            Open-Meteo.com
          </a>{" "}
          (
          <a className={linkClass} href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            CC BY 4.0
          </a>
          ) · Map ©{" "}
          <a className={linkClass} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap contributors
          </a>{" "}
          · Forecasts are estimates. Don&apos;t use this app while driving.
        </p>
      </div>
    </footer>
  )
}
