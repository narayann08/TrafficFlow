"use client"

/**
 * loading-card.tsx: skeleton shown while data loads. After 5 s it explains that
 * the free server may be waking up (SWR keeps retrying on its own).
 * `bare` drops the card frame, for use inside a panel that already has one.
 */

import { useEffect, useState } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

const SLOW_LOAD_MS = 5_000

/** Nothing for the first 5 seconds, then why it takes so long. */
export function SlowLoadNote({ className }: { className?: string }) {
  const [isSlow, setIsSlow] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_LOAD_MS)
    return () => clearTimeout(timer)
  }, [])

  if (!isSlow) return null
  return <p className={cn("text-[13px] text-muted-foreground", className)}>The server is waking up. This can take up to a minute.</p>
}

export function LoadingCard({ className, lines = 3, bare }: { className?: string; lines?: number; bare?: boolean }) {
  return (
    <div className={cn(!bare && "panel p-6", className)} aria-busy="true" aria-label="Loading">
      <div className="space-y-3">
        {Array.from({ length: lines }, (_, index) => (
          <Skeleton key={index} className={cn("h-3.5", index === 0 ? "w-1/3" : index % 3 === 2 ? "w-2/3" : "w-full")} />
        ))}
      </div>
      <SlowLoadNote className="mt-4" />
    </div>
  )
}
