/**
 * model/page.tsx: "How it works". The four steps from reading to checked forecast,
 * the model in use and how it compares (GET /api/model), the daily accuracy
 * check (GET /api/model/accuracy), and the honest limits.
 */

import { PageContainer } from "@/components/layout/page-container"
import { AccuracyPanel } from "@/components/model/accuracy-panel"
import { ModelCard } from "@/components/model/model-card"

const STEPS = [
  {
    title: "Collect",
    text: "Every 30 minutes, the travel time on the main roads within 250 m of 40 junctions is read from TomTom, with the weather from Open-Meteo.",
  },
  {
    title: "Learn",
    text: "Once a week, four models learn each junction's rhythm: a historical average (the baseline), KNN, Random Forest and Gradient Boosting. They are tested on the newest days, which none of them saw.",
  },
  {
    title: "Forecast",
    text: "The winner forecasts every half hour for today and the next 6 days, using the time, the day, holidays, festivals and the weather forecast.",
  },
  {
    title: "Check",
    text: "Each day's forecasts are saved at midnight and compared with what really happened the next day. Those scores are below, unedited.",
  },
]

const LIMITATIONS = [
  "Forecasts are averages of what usually happens. Accidents, VIP movements, protests and sudden road work can't be foreseen.",
  "Percentages compare travel time with an empty road; they are not a speed in km/h.",
  "A junction is scored on all its main roads within 250 m together, so one jammed approach can be worse than its score.",
  "With only a few weeks of data, rare days (festivals, heavy rain) have been seen only a few times, so forecasts for them are less sure.",
  "Weather forecasts can be wrong, and the traffic forecast inherits that.",
]

export default function ModelPage() {
  return (
    <PageContainer className="space-y-8">
      <div className="max-w-3xl space-y-4 pt-4 sm:pt-8">
        <h1 className="display text-[40px] text-balance sm:text-6xl">How it works</h1>
        <p className="text-lg leading-relaxed text-muted-foreground">
          TrafficFlow collects readings, learns each junction&apos;s rhythm, forecasts the days ahead, then checks itself against what really
          happened.
        </p>
      </div>

      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, index) => (
          <li key={step.title} className="panel space-y-2 p-5">
            <p className="figure readout text-2xl text-accent">{index + 1}</p>
            <h2 className="font-semibold">{step.title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{step.text}</p>
          </li>
        ))}
      </ol>

      <ModelCard />
      <AccuracyPanel />

      <section className="panel space-y-3 p-5 sm:p-6">
        <h2 className="font-semibold">Limitations</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
          {LIMITATIONS.map((limitation) => (
            <li key={limitation}>{limitation}</li>
          ))}
        </ul>
      </section>
    </PageContainer>
  )
}
