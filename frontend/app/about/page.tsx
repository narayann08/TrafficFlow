/**
 * about/page.tsx: what TrafficFlow is, where the data comes from (with
 * licences), how often it updates, and its honest limitations.
 */

import Link from "next/link"
import { PageContainer } from "@/components/layout/page-container"

const SOURCES = [
  {
    name: "TomTom Traffic Flow",
    href: "https://developer.tomtom.com",
    what: "How fast the roads around each junction move compared with free flow, from GPS data of many vehicles.",
    licence: "© TomTom, used under TomTom's developer terms. Raw readings are never redistributed.",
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
  "A junction is scored on all its main roads within 250 m together, so one jammed approach can be worse than the score suggests. Its page also shows the slowest quarter of those roads.",
  "Speeds are TomTom's view of traffic. At night there is little live data, so values lean on TomTom's history.",
  "Accidents, VIP movements and sudden road work can't be known in advance.",
  "Forecasts will be estimates. Don't use this app while driving.",
]

const linkClass = "font-medium text-foreground underline decoration-foreground/25 underline-offset-4 hover:text-accent hover:decoration-accent"

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3 border-t border-border py-8 md:grid-cols-[280px_1fr] md:gap-10 md:py-10">
      <h2 className="display text-2xl sm:text-3xl">{title}</h2>
      <div className="max-w-2xl">{children}</div>
    </section>
  )
}

export default function AboutPage() {
  return (
    <PageContainer>
      <div className="max-w-4xl space-y-6 pb-12 pt-4 sm:pt-10">
        <h1 className="display text-[40px] text-balance sm:text-6xl">
          Real traffic readings for Ahmedabad&apos;s busiest junctions.
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground sm:text-xl">
          TrafficFlow shows how fast traffic is moving right now, how today compares with a normal week, and,
          once enough data exists, when it will be quietest. Every number on the site comes from a real reading.
        </p>
      </div>

      <Section title="How often it updates">
        <p className="text-lg leading-relaxed text-muted-foreground">
          Every 30 minutes, TrafficFlow reads how traffic is moving around each junction from TomTom and saves the weather at the same
          time. The site checks for new readings every minute, and the header on every page shows how fresh they are.
        </p>
      </Section>

      <Section title="Data sources">
        <ul className="space-y-5">
          {SOURCES.map((source) => (
            <li key={source.name}>
              <a href={source.href} target="_blank" rel="noreferrer" className={linkClass}>
                {source.name}
              </a>
              <p className="mt-1 text-muted-foreground">{source.what}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{source.licence}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Limitations">
        <ul className="list-disc space-y-2 pl-5 leading-relaxed text-muted-foreground">
          {LIMITATIONS.map((limitation) => (
            <li key={limitation}>{limitation}</li>
          ))}
        </ul>
        <p className="mt-4">
          <Link href="/model" className={linkClass}>
            How forecasts will work
          </Link>
        </p>
      </Section>
    </PageContainer>
  )
}
