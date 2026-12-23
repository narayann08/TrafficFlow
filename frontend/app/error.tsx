"use client"

/**
 * error.tsx: catches unhandled route errors inside the shared layout so the header,
 * footer and a retry action stay usable instead of showing a blank screen.
 */

import Link from "next/link"
import { RotateCw } from "lucide-react"
import { PageContainer, PageHeader } from "@/components/layout/page-container"

export default function RouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <PageContainer className="space-y-8 pb-16">
      <PageHeader
        title="Something went wrong"
        lead="This page ran into an unexpected error. You can try loading it again or return to the live map."
      />
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" onClick={reset}>
          <RotateCw className="size-4" strokeWidth={1.75} aria-hidden />
          Try again
        </button>
        <Link href="/" className="btn btn-secondary">
          Back to live map
        </Link>
      </div>
    </PageContainer>
  )
}
