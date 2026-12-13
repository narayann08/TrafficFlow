/**
 * coming-soon-card.tsx: placeholder for pages that arrive in a later phase
 * (Plan a trip, How it works), with the real data-collection progress beside it.
 */

import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { PageContainer } from "@/components/layout/page-container"
import { CollectingDataCard } from "@/components/states/collecting-data-card"

export function ComingSoonCard({ title, message }: { title: string; message: string }) {
  return (
    <PageContainer className="grid min-h-[60dvh] items-center gap-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-16">
      <section className="max-w-3xl">
        <p className="text-sm font-semibold text-accent">Coming soon</p>
        <h1 className="display mt-3 text-5xl sm:text-7xl">{title}</h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground">{message}</p>
        <Link href="/" className="btn btn-primary mt-8">
          See live traffic <ChevronRight className="size-4" aria-hidden />
        </Link>
      </section>
      <CollectingDataCard />
    </PageContainer>
  )
}
