"use client"

/**
 * error-card.tsx: short, honest error message with a Retry button.
 * Never falls back to invented numbers.
 */

import { AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ApiError } from "@/lib/api"
import { cn } from "@/lib/utils"

/** A title and a sentence a visitor can understand, from any thrown error. */
function describeError(error: unknown): { title: string; message: string } {
  if (error instanceof ApiError && error.status !== 0 && error.status < 500) {
    return { title: "Something went wrong", message: error.message }
  }
  return {
    title: "Service unavailable",
    message: "We can't reach the TrafficFlow server right now. Please try again in a moment.",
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
    <div role="alert" className={cn("rounded-xl border border-destructive/40 bg-card p-5", className)}>
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
        <div className="space-y-3">
          <div>
            <p className="font-semibold">{title}</p>
            <p className="text-sm text-muted-foreground">{message}</p>
          </div>
          {onRetry && (
            <Button variant="outline" size="sm" onClick={onRetry}>
              Retry
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
