/**
 * coming-soon-card.tsx: placeholder for pages that arrive in a later phase
 * (Plan a trip, How it works), left-aligned like the Live page headline.
 */

import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { PageContainer } from "@/components/layout/page-container"

export function ComingSoonCard({ title, message }: { title: string; message: string }) {
  return (
    <PageContainer className="flex min-h-[60dvh] items-center">
      <section className="max-w-3xl">
        <p className="text-sm font-semibold text-accent">Coming soon</p>
        <h1 className="display mt-3 text-5xl sm:text-7xl">{title}</h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground">{message}</p>
        <Link href="/" className="btn btn-primary mt-8">
          See live traffic <ChevronRight className="size-4" aria-hidden />
        </Link>
      </section>
    </PageContainer>
  )
}
