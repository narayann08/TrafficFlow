"use client"

/**
 * loading-card.tsx: skeleton shown while data loads. After 5 s it explains that
 * the free server may be waking up (SWR keeps retrying on its own).
 */

import { useEffect, useState } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

const SLOW_LOAD_MS = 5_000

export function LoadingCard({ className, lines = 3 }: { className?: string; lines?: number }) {
  const [isSlow, setIsSlow] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_LOAD_MS)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div className={cn("rounded-xl border border-border bg-card p-5", className)} aria-busy="true">
      <div className="space-y-3">
        {Array.from({ length: lines }, (_, index) => (
          <Skeleton key={index} className={cn("h-4 bg-muted", index === 0 ? "w-1/3" : "w-full")} />
        ))}
      </div>
      {isSlow && (
        <p className="mt-4 text-sm text-muted-foreground">
          The server is waking up. This can take up to a minute.
        </p>
      )}
    </div>
  )
}
