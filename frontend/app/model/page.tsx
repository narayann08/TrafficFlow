/**
 * model/page.tsx: "How it works". The four steps from reading to checked forecast,
 * the model in use and how it compares (GET /api/model), the daily accuracy
 * check (GET /api/model/accuracy), and the limits of the forecasts (the limits of
 * the readings are on About).
 */

import Link from "next/link"
import { PageContainer, PageHeader } from "@/components/layout/page-container"
import { AccuracyPanel } from "@/components/model/accuracy-panel"
import { ModelCard } from "@/components/model/model-card"

const STEPS = [
  {
    title: "Collect",
    text: "Every 30 minutes, the travel time on the main roads within 250\u00a0m of 40 junctions is read from TomTom, with the weather from Open-Meteo.",
  },
  {
    title: "Learn",
    text: "Once a week, four models (a historical average, KNN, Random Forest and Gradient Boosting) learn each junction's rhythm and are tested on the newest days, which none of them saw.",
  },
  {
    title: "Forecast",
    text: "The winner forecasts every half hour of today and the next 6 days, from the time, the day, holidays, festivals and the weather forecast.",
  },
  {
    title: "Check",
    text: "Each day's forecasts are saved and compared with what really happened once the day is over, and the scores are shown below, unedited.",
  },
]

// Only the limits of the forecasts: the limits of the readings themselves are on About.
const LIMITATIONS = [
  "Forecasts are averages of what usually happens. Accidents, VIP movements, protests and sudden road work can't be foreseen.",
  "With only a few weeks of data, rare days (festivals, heavy rain) have been seen only a few times, so forecasts for them are less sure.",
  "Weather forecasts can be wrong, and the traffic forecast inherits that.",
]

export default function ModelPage() {
  return (
    <PageContainer className="space-y-12">
      <PageHeader
        title="How it works"
        lead="TrafficFlow collects readings, learns each junction's rhythm, forecasts the days ahead, then checks itself against what really happened."
      />

      {/* the steps as a drawn pipeline: numbered stops on one line, down the page on phones, across on desktop */}
      <ol className="grid gap-8 lg:grid-cols-4 lg:gap-8">
        {STEPS.map((step, index) => (
          <li key={step.title} className="relative pl-12 lg:pt-12 lg:pl-0">
            {index < STEPS.length - 1 && (
              <span
                className="absolute top-8 -bottom-8 left-[15px] w-px bg-border-strong lg:top-[15px] lg:right-[-2rem] lg:bottom-auto lg:left-8 lg:h-px lg:w-auto"
                aria-hidden
              />
            )}
            <span
              className="absolute top-0 left-0 grid size-8 place-items-center rounded-full border border-border-strong bg-card text-[13px] font-semibold"
              aria-hidden
            >
              {index + 1}
            </span>
            <h2 className="font-semibold leading-8 lg:leading-normal">{step.title}</h2>
            <p className="mt-1 text-sm leading-6 text-soft text-pretty">{step.text}</p>
          </li>
        ))}
      </ol>

      <ModelCard />
      <AccuracyPanel />

      <section id="limitations" className="grid scroll-mt-24 gap-4 border-t border-border pt-10 md:grid-cols-[280px_minmax(0,1fr)] md:gap-10">
        <h2 className="display text-[24px]">Limits of the forecasts</h2>
        <div className="max-w-2xl">
          <ul className="divide-y divide-border">
            {LIMITATIONS.map((limitation) => (
              <li key={limitation} className="py-3 text-[15px] leading-6 text-soft first:pt-0">
                {limitation}
              </li>
            ))}
          </ul>
          <p className="mt-6">
            <Link href="/about#limitations" className="link">
              Limits of the readings themselves
            </Link>
          </p>
        </div>
      </section>
    </PageContainer>
  )
}
