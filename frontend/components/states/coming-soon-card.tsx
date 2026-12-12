/**
 * coming-soon-card.tsx: placeholder for pages that arrive in a later phase
 * (Plan a trip, How it works).
 */

import Link from "next/link"
import { Construction } from "lucide-react"

export function ComingSoonCard({ title, message }: { title: string; message: string }) {
  return (
    <section className="mx-auto max-w-xl rounded-xl border border-border bg-card p-8 text-center">
      <Construction className="mx-auto mb-4 size-8 text-accent" aria-hidden />
      <h1 className="font-display text-4xl tracking-wide">{title}</h1>
      <p className="mt-3 text-muted-foreground">{message}</p>
      <Link href="/" className="mt-6 inline-block text-sm text-primary hover:underline">
        ← Back to live traffic
      </Link>
    </section>
  )
}
