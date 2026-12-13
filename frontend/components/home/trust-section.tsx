/**
 * trust-section.tsx: what a visitor can rely on. Each statement describes how
 * the site really works; no figures or claims beyond that.
 */

import Link from "next/link"
import { CalendarClock, MessageSquareText, Satellite, ShieldCheck } from "lucide-react"

const POINTS = [
  {
    icon: Satellite,
    title: "Real readings",
    text: "Speeds come from TomTom and are saved every 30 minutes. Nothing on screen is made up.",
  },
  {
    icon: CalendarClock,
    title: "Age on every screen",
    text: "The header says when the data was last updated, and late readings are marked as delayed.",
  },
  {
    icon: MessageSquareText,
    title: "Said in words",
    text: "Every level is written as Low, Normal, High or Heavy, so you never rely on colour alone.",
  },
  {
    icon: ShieldCheck,
    title: "No guessed forecasts",
    text: "Forecasts appear only after 14 days of real data, and their accuracy will be shown beside them.",
  },
]

export function TrustSection() {
  return (
    <section className="border-y border-border bg-card">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:py-24">
        <div>
          <h2 className="display text-4xl sm:text-5xl">Numbers you can check</h2>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-muted-foreground">
            TrafficFlow shows what was measured, when it was measured, and says so when it doesn&apos;t know.
          </p>
          <Link href="/about" className="mt-6 inline-block font-semibold text-accent underline-offset-4 hover:underline">
            Where the data comes from
          </Link>
        </div>
        <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2">
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="border-l-2 border-border pl-5">
              <Icon className="size-6 text-accent" strokeWidth={1.5} aria-hidden />
              <h3 className="mt-3 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
