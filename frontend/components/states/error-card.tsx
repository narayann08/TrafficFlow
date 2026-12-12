"use client"

/**
 * error-card.tsx: says plainly what failed and offers Retry.
 * Never falls back to invented numbers.
 */

import { Button } from "@/components/ui/button"
import { ApiError } from "@/lib/api"
import { cn } from "@/lib/utils"

/** A title and a sentence a visitor can act on, from any thrown error. */
function describeError(error: unknown): { title: string; message: string } {
  if (error instanceof ApiError && error.status !== 0 && error.status < 500) {
    return { title: "This request didn't work", message: error.message }
  }
  return {
    title: "Service unavailable",
    message: "The TrafficFlow server isn't responding. It retries on its own, or you can retry now.",
  }
}

export function ErrorCard({
  error,
  onRetry,
  className,
}: {
  error: unknown
  onRetry?: () => void
  className?: string
}) {
  const { title, message } = describeError(error)
  return (
    <div
      role="alert"
      className={cn("rounded-xl border border-border border-l-4 border-l-destructive bg-card p-5", className)}
    >
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{message}</p>
      {onRetry && (
        <Button className="mt-4" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  )
}
