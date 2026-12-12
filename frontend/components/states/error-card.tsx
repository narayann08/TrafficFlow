"use client"

/**
 * error-card.tsx: says plainly what failed and offers Retry.
 * Never falls back to invented numbers.
 */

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
    <div role="alert" className={cn("panel border-destructive/30 p-5", className)}>
      <p className="flex items-center gap-2 font-semibold">
        <span className="size-2 rounded-full bg-destructive" aria-hidden />
        {title}
      </p>
      <p className="mt-1.5 text-sm text-muted-foreground">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
        >
          Retry
        </button>
      )}
    </div>
  )
}
