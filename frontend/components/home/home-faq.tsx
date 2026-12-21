/**
 * home-faq.tsx: plain-English answers to the questions first-time commuters and
 * evaluators ask most, using real <details>/<summary> elements in the site's
 * two-column editorial layout.
 */

import { ChevronDown } from "lucide-react"
import Link from "next/link"

interface FaqItem {
  question: string
  answer: React.ReactNode
}

const QUESTIONS: FaqItem[] = [
  {
    question: "How is this different from Google Maps?",
    answer: (
      <>
        Navigation apps focus on turn-by-turn routing right now. TrafficFlow saves its own readings of 40 key Ahmedabad junctions every
        30&nbsp;minutes so you can see whether right now is normal for this weekday, inspect a junction&apos;s full typical week, and compare
        forecasted departure times up to 7&nbsp;days ahead.
      </>
    ),
  },
  {
    question: "Where do the numbers come from—are any of them made up?",
    answer: (
      <>
        Every figure is real. Live road travel times come from TomTom&apos;s traffic flow tiles, weather comes from Open-Meteo, and the map is
        OpenStreetMap. If a reading is late or the server is asleep, the site says so openly instead of inventing placeholder numbers.{" "}
        <Link href="/model#sources" className="link">
          Data sources and limits
        </Link>
      </>
    ),
  },
  {
    question: "Why update every 30 minutes instead of every second?",
    answer: (
      <>
        Half-hour intervals are frequent enough to capture morning and evening build-ups cleanly while keeping a steady, complete 24-hour
        archive for training forecasts. Every page shows the exact Indian time of the reading currently on screen.
      </>
    ),
  },
  {
    question: "How are the forecasts made, and can I trust them?",
    answer: (
      <>
        TrafficFlow tests four forecasting methods (historical average, KNN, Random Forest, and Gradient Boosting) on unseen days using time
        of day, weekday, holidays, festivals, and weather forecasts. Every night&apos;s forecasts are graded against the next day&apos;s real
        readings—and accidents or sudden roadwork can never be predicted.{" "}
        <Link href="/model" className="link">
          See the model and tracked accuracy
        </Link>
      </>
    ),
  },
  {
    question: "Do I need an account to save my junctions or commute?",
    answer: (
      <>
        No login or account is needed. Starred junctions and your saved trip-planner route stay privately on your own device in browser
        storage, and you can share any planned trip as a plain link.
      </>
    ),
  },
]

export function HomeFaq() {
  return (
    <section id="questions" className="shell scroll-mt-20" aria-labelledby="faq-heading">
      <div className="grid gap-6 border-t border-border pt-12 md:grid-cols-[280px_minmax(0,1fr)] md:gap-12">
        <div>
          <h2 id="faq-heading" className="display text-[28px] sm:text-[36px]">
            Questions
          </h2>
          <p className="mt-3 text-[15px] leading-6 text-soft">
            How TrafficFlow measures Ahmedabad, how forecasts are graded, and what stays on your device.
          </p>
        </div>

        <div className="divide-y divide-border border-t border-border md:border-t-0">
          {QUESTIONS.map((item) => (
            <details key={item.question} className="group py-4 first:pt-4 md:first:pt-0">
              <summary className="flex list-none items-center justify-between gap-4 rounded-[8px] py-1 text-[16px] font-semibold text-foreground transition-colors hover:text-accent [&::-webkit-details-marker]:hidden">
                <span>{item.question}</span>
                <ChevronDown
                  className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
                  strokeWidth={1.75}
                  aria-hidden
                />
              </summary>
              <p className="mt-2.5 max-w-2xl text-[15px] leading-7 text-soft">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
