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
    figure: "30 min",
    text: "Every 30 minutes, the travel time on the main roads within 250 m of 40 junctions is read from TomTom, with the weather from Open-Meteo.",
  },
  {
    title: "Learn",
    figure: "4 models",
    text: "Once a week, four models learn each junction's rhythm: a historical average (the baseline), KNN, Random Forest and Gradient Boosting. They are tested on the newest days, which none of them saw.",
  },
  {
    title: "Forecast",
    figure: "7 days",
    text: "The winner forecasts every half hour for today and the next 6 days, using the time, the day, holidays, festivals and the weather forecast.",
  },
  {
    title: "Check",
    figure: "Daily",
    text: "Each day's forecasts are saved at midnight and compared with what really happened the next day. Those scores are below, unedited.",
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

      <ol className="panel grid gap-px overflow-hidden bg-border sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="bg-card p-6 transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--muted)_50%,var(--card))]"
          >
            <p className="text-[13px] text-muted-foreground">Step {index + 1}</p>
            <p className="figure mt-4 text-[32px]">{step.figure}</p>
            <h2 className="mt-4 font-semibold">{step.title}</h2>
            <p className="mt-2 text-sm leading-6 text-soft">{step.text}</p>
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
