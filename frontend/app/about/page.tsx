/**
 * about/page.tsx: what TrafficFlow is, who built it, where the data comes from
 * (with licences), how often it updates, and its honest limitations.
 */

import Link from "next/link"
import { TrafficLightLogo } from "@/components/brand/traffic-light-logo"
import { TEAM } from "@/lib/site"

const SOURCES = [
  {
    name: "TomTom Traffic Flow",
    href: "https://developer.tomtom.com",
    what: "Live speed and free-flow speed at each junction, from GPS data of many vehicles.",
    licence: "© TomTom. Used under TomTom's developer terms; raw data is never redistributed.",
  },
  {
    name: "Open-Meteo",
    href: "https://open-meteo.com",
    what: "Current weather and hourly forecasts for the city centre.",
    licence: "Weather data by Open-Meteo.com, licensed CC BY 4.0.",
  },
  {
    name: "OpenStreetMap",
    href: "https://www.openstreetmap.org/copyright",
    what: "The background map.",
    licence: "© OpenStreetMap contributors, ODbL.",
  },
]

const LIMITATIONS = [
  "Each junction is one road segment in one direction; a junction has many approaches.",
  "Speeds are TomTom's view of traffic. At night there is little live data, so values lean on TomTom's history.",
  "Accidents, VIP movements and sudden road work are not known in advance.",
  "Forecasts will be estimates. Don't use this app while driving.",
]

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-5">
      <h2 className="font-display text-2xl tracking-wide">{title}</h2>
      {children}
    </section>
  )
}

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-6 py-4">
        <TrafficLightLogo className="hidden sm:flex" />
        <div>
          <h1 className="font-display text-5xl tracking-wide">
            <span className="text-primary">Traffic</span>Flow
          </h1>
          <p className="mt-2 text-muted-foreground">
            Live congestion at busy Ahmedabad junctions, built only from real readings. Forecasts will follow
            once enough data has been collected to train a model honestly.
          </p>
        </div>
      </div>

      <Section title="How often data updates">
        <p className="text-sm text-muted-foreground">
          A collector asks TomTom about every junction every 30 minutes and saves the weather at the same time.
          The website checks for new readings every minute. The badge in the header shows how fresh the data is.
        </p>
      </Section>

      <Section title="Data sources">
        <ul className="space-y-3 text-sm">
          {SOURCES.map((source) => (
            <li key={source.name}>
              <a href={source.href} target="_blank" rel="noreferrer" className="font-semibold hover:underline">
                {source.name}
              </a>
              <p className="text-muted-foreground">{source.what}</p>
              <p className="text-xs text-muted-foreground">{source.licence}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Limitations">
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {LIMITATIONS.map((limitation) => (
            <li key={limitation}>{limitation}</li>
          ))}
        </ul>
        <p className="text-sm">
          More on how forecasts will work:{" "}
          <Link href="/model" className="text-primary hover:underline">
            How it works
          </Link>
        </p>
      </Section>

      <Section title="Team">
        <p className="text-sm text-muted-foreground">
          {TEAM.join(", ")}. A non-commercial student project.
        </p>
      </Section>
    </div>
  )
}
