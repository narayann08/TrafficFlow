/**
 * about/page.tsx: what TrafficFlow is, where the data comes from (with
 * licences), how often it updates, and its honest limitations.
 */

import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { PageContainer, PageHeader } from "@/components/layout/page-container"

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
  "Forecasts are estimates of what usually happens. Don't use this app while driving.",
]

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 grid gap-4 border-t border-border py-10 md:grid-cols-[280px_minmax(0,1fr)] md:gap-10">
      <h2 className="display text-[24px]">{title}</h2>
      <div className="max-w-2xl">{children}</div>
    </section>
  )
}

export default function AboutPage() {
  return (
    <PageContainer>
      <PageHeader
        className="pb-12"
        title="Real traffic readings for Ahmedabad's busiest junctions"
        lead="TrafficFlow shows how fast traffic is moving right now, how today compares with a normal week, and when it is likely to be quietest. Every number on the site comes from a real reading."
      />

      <Section title="How often it updates" id="updates">
        <p className="text-[15px] leading-7 text-soft">
          Every 30 minutes, TrafficFlow reads how traffic is moving around each junction from TomTom and saves the weather at the same
          time. The site checks for new readings every minute. The header on every page shows the time of the latest reading, and says Delayed if a
          reading is late. All times on the site are Indian time.
        </p>
      </Section>

      <Section title="Data sources">
        <ul className="divide-y divide-border">
          {SOURCES.map((source) => (
            <li key={source.name} className="py-4 first:pt-0">
              <a href={source.href} target="_blank" rel="noreferrer" className="group inline-flex items-center gap-1 font-medium transition-colors hover:text-accent">
                {source.name}
                <ArrowUpRight className="size-4 text-muted-foreground transition-colors group-hover:text-accent" strokeWidth={1.75} aria-hidden />
              </a>
              <p className="mt-1 text-[15px] leading-6 text-soft">{source.what}</p>
              <p className="mt-1 text-[13px] text-muted-foreground">{source.licence}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Limitations">
        <ul className="divide-y divide-border">
          {LIMITATIONS.map((limitation) => (
            <li key={limitation} className="py-3 text-[15px] leading-6 text-soft first:pt-0">
              {limitation}
            </li>
          ))}
        </ul>
        <p className="mt-6">
          <Link href="/model" className="link">
            How forecasts work
          </Link>
        </p>
      </Section>
    </PageContainer>
  )
}
