/**
 * model/page.tsx: "How it works", which is also the About page (/about comes here).
 * What TrafficFlow is, with live figures on what has been collected; the four steps
 * from reading to checked forecast, each linking to its part below; how a reading is
 * made and how often; the forecasts: the model in use and how it compares
 * (GET /api/model) and the nightly check (GET /api/model/accuracy); where the data
 * comes from, with licences; and the limits of the readings and of the forecasts.
 */

import type { Metadata } from "next"
import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { PageContainer, PageHeader } from "@/components/layout/page-container"
import { AccuracyPanel } from "@/components/model/accuracy-panel"
import { CollectionFacts } from "@/components/model/collection-facts"
import { JumpToPart } from "@/components/model/jump-to-part"
import { ModelCard } from "@/components/model/model-card"

export const metadata: Metadata = {
  title: "How it works",
  description:
    "How TrafficFlow measures Ahmedabad junctions every 30 minutes, trains and compares four forecast models, and scores accuracy against real readings every night.",
}

const STEPS = [
  {
    title: "Collect",
    text: "Every 30 minutes, the travel time on the main roads within 250\u00a0m of 40 junctions is read from TomTom, with the weather from Open-Meteo.",
    href: "#reading",
    more: "How a reading is made",
  },
  {
    title: "Learn",
    text: "Once a week, four models (a historical average, KNN, Random Forest and Gradient Boosting) learn each junction's rhythm and are tested on the newest days, which none of them saw.",
    href: "#forecasts",
    more: "The models compared",
  },
  {
    title: "Forecast",
    text: "The winner forecasts every half hour of today and the next 6 days, from the time, the kind of day and holidays. The trained models also know the festivals and the weather forecast.",
    href: "/plan",
    more: "Plan a trip with it",
  },
  {
    title: "Check",
    text: "Each night, the day's forecasts are compared with what really happened, and the scores are shown here, unedited.",
    href: "#check",
    more: "Were we right?",
  },
]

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
    what: "The background map, and the road distances behind the planner's trip times (measured with OSRM).",
    licence: "© OpenStreetMap contributors, ODbL.",
  },
]

const LIMITS = [
  {
    of: "The readings",
    items: [
      "A junction is scored on all its main roads within 250\u00a0m together, so one jammed approach can be worse than the score suggests. Its page also shows the slowest quarter of those roads.",
      "Percentages compare travel time with an empty road; they are not a speed in km/h.",
      "Speeds are TomTom's view of traffic. At night there is little live data, so values lean on TomTom's history.",
    ],
  },
  {
    of: "The forecasts",
    items: [
      "Forecasts are averages of what usually happens. Accidents, VIP movements, protests and sudden road work can't be foreseen.",
      "With only a few weeks of data, rare days (festivals, heavy rain) have been seen only a few times, so forecasts for them are less sure.",
      "Weather forecasts can be wrong, and a trained model that uses them inherits that.",
      "Trip times are for a car, from the first junction you pick to the last. They take the road distance at 30.6\u00a0km/h, Ahmedabad's empty-road speed in TomTom's Traffic Index for 2025, and slow it by the forecast at each junction. The way there and the last stretch home aren't counted.",
    ],
  },
]

/** A part of the page: its title on the left, the text on the right, on wide screens. */
function Section({ title, id, children }: { title: string; id: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="grid scroll-mt-24 gap-4 border-t border-border pt-10 md:grid-cols-[280px_minmax(0,1fr)] md:gap-10">
      <h2 id={`${id}-title`} className="display text-[24px]">
        {title}
      </h2>
      <div className="max-w-2xl">{children}</div>
    </section>
  )
}

/** The four steps as a route: numbered route markers joined by a road's centre line. */
function Steps() {
  return (
    <ol className="grid gap-8 lg:grid-cols-4 lg:gap-8">
      {STEPS.map((step, index) => (
        <li key={step.title} className="relative flex flex-col pl-12 lg:pt-12 lg:pl-0">
          {index < STEPS.length - 1 && (
            <span
              className="absolute top-9 -bottom-7 left-[15px] w-0 border-l-2 border-dashed border-border-strong lg:top-[15px] lg:right-[-1.75rem] lg:bottom-auto lg:left-10 lg:h-0 lg:w-auto lg:border-t-2 lg:border-l-0"
              aria-hidden
            />
          )}
          <span className="road-sign absolute top-0 left-0 grid size-8 place-items-center text-[14px] font-semibold" aria-hidden>
            {index + 1}
          </span>
          <h2 className="font-semibold leading-8 lg:leading-normal">{step.title}</h2>
          <p className="mt-1 text-sm leading-6 text-soft">{step.text}</p>
          <Link href={step.href} className="link mt-auto self-start pt-2 text-sm">
            {step.more}
          </Link>
        </li>
      ))}
    </ol>
  )
}

export default function HowItWorksPage() {
  return (
    <PageContainer className="space-y-12">
      <JumpToPart />
      <div className="space-y-6">
        <PageHeader
          title="How it works"
          lead="TrafficFlow shows how fast traffic is moving at Ahmedabad's busiest junctions right now, how today compares with a normal week, and when it is likely to be quietest. Every number on the site comes from a real reading."
        />
        <CollectionFacts />
      </div>

      <Steps />

      <Section title="How a reading is made" id="reading">
        <div className="space-y-4 text-[15px] leading-7 text-soft">
          <p>
            For each junction, TrafficFlow takes TomTom&apos;s live traffic map and measures every main road within 250&nbsp;m of it. The
            percentage is how long those roads take to drive when they are empty, divided by how long they take now. 100% is free-flowing
            traffic; 50% means the same drive takes twice as long.
          </p>
          <p>
            It compares time rather than average speed, because a jam costs more time than a fast stretch wins back. One jammed approach
            can still hide in a junction&apos;s total, so its page also shows the slowest quarter of its roads.
          </p>
          <p>
            Each percentage falls in one of four levels, from Free flow to Jammed.{" "}
            <Link href="/#levels" className="link">
              What each level means
            </Link>
          </p>
        </div>
      </Section>

      <Section title="How often it updates" id="updates">
        <p className="text-[15px] leading-7 text-soft">
          Every 30&nbsp;minutes, TrafficFlow reads how traffic is moving around each junction from TomTom and saves the weather at the same
          time. The site checks for new readings every minute. The header on every page shows the time of the latest reading, and says Delayed
          if a reading is late. All times on the site are Indian time.
        </p>
      </Section>

      <section id="forecasts" aria-labelledby="forecasts-title" className="scroll-mt-24 space-y-6 border-t border-border pt-10">
        <div className="grid gap-4 md:grid-cols-[280px_minmax(0,1fr)] md:gap-10">
          <h2 id="forecasts-title" className="display text-[24px]">
            The forecasts
          </h2>
          <p className="max-w-2xl text-[15px] leading-7 text-soft">
            A trained model is used only when it beats a plain average of past weeks on days it never saw. Until then, and whenever it
            doesn&apos;t, the forecasts are that average.
          </p>
        </div>
        <ModelCard />
        <div id="check" className="scroll-mt-24">
          <AccuracyPanel />
        </div>
      </section>

      <Section title="Where the data comes from" id="sources">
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

      <Section title="Limits" id="limitations">
        <div className="space-y-8">
          {LIMITS.map((group) => (
            <div key={group.of}>
              <h3 className="font-semibold">{group.of}</h3>
              <ul className="mt-2 divide-y divide-border">
                {group.items.map((limit) => (
                  <li key={limit} className="py-3 text-[15px] leading-6 text-soft">
                    {limit}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>
    </PageContainer>
  )
}
