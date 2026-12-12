/**
 * coming-soon-card.tsx: placeholder for pages that arrive in a later phase
 * (Plan a trip, How it works).
 */

import Link from "next/link"

export function ComingSoonCard({ title, message }: { title: string; message: string }) {
  return (
    <section className="max-w-2xl space-y-4 py-8">
      <p className="text-sm font-semibold text-muted-foreground">Coming soon</p>
      <h1 className="text-5xl font-extrabold tracking-[-0.035em] sm:text-6xl">{title}</h1>
      <p className="text-lg leading-relaxed text-muted-foreground">{message}</p>
      <Link
        href="/"
        className="inline-block font-semibold underline decoration-border underline-offset-4 hover:decoration-foreground"
      >
        See live traffic
      </Link>
    </section>
  )
}
