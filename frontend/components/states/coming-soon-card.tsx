/**
 * coming-soon-card.tsx: placeholder for pages that arrive in a later phase
 * (Plan a trip, How it works), laid out like a centred editorial hero.
 */

import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { PageContainer } from "@/components/layout/page-container"

export function ComingSoonCard({ title, message }: { title: string; message: string }) {
  return (
    <PageContainer className="flex min-h-[60dvh] items-center justify-center text-center">
      <section className="max-w-3xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-[13px] text-muted-foreground">
          <span className="size-1.5 rounded-full bg-accent" aria-hidden />
          Coming soon
        </span>
        <h1 className="display mt-6 text-[52px] sm:text-8xl">{title}</h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground sm:text-xl">{message}</p>
        <Link
          href="/"
          className="mt-8 inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-[15px] font-medium text-primary-foreground transition-colors hover:bg-primary/85"
        >
          See live traffic <ChevronRight className="size-4" aria-hidden />
        </Link>
      </section>
    </PageContainer>
  )
}
