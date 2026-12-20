"use client"

/**
 * error-card.tsx: says plainly what failed and how to fix it, and offers Retry
 * (which shows that it is working, and says so if the retry fails too).
 * Never falls back to invented numbers.
 */

import { CircleAlert, LoaderCircle, RotateCw } from "lucide-react"
import { useState } from "react"
import { ApiError } from "@/lib/api"
import { cn } from "@/lib/utils"

/** A title and a sentence a visitor can act on, from any thrown error. */
function describeError(error: unknown): { title: string; message: string } {
  if (error instanceof ApiError && error.status !== 0 && error.status < 500) {
    return { title: "This request didn't work", message: error.message }
  }
  return {
    title: "The TrafficFlow server isn't responding",
    message: "It may be waking up or restarting. The page retries on its own every minute, or you can retry now.",
  }
}

export function ErrorCard({
  error,
  onRetry,
  className,
}: {
  error: unknown
  onRetry?: () => unknown // may return a promise; the button waits for it
  className?: string
}) {
  const { title, message } = describeError(error)
  const [state, setState] = useState<"idle" | "retrying" | "failed">("idle")

  async function retry() {
    if (!onRetry) return
    setState("retrying")
    try {
      await onRetry()
    } catch {
      // handled below
    }
    // On success the parent swaps this card for the data and this is a no-op;
    // if the card is still here, the retry failed.
    setState("failed")
  }

  return (
    <div role="alert" className={cn("panel flex gap-3 p-5 sm:p-6", className)}>
      <CircleAlert className="mt-0.5 size-[18px] shrink-0 text-destructive" strokeWidth={1.75} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="mt-1 text-sm leading-6 text-soft">{message}</p>
        {onRetry && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" onClick={retry} disabled={state === "retrying"} className="btn btn-secondary">
              {state === "retrying" ? (
                <LoaderCircle className="size-4 animate-spin" strokeWidth={1.75} aria-hidden />
              ) : (
                <RotateCw className="size-4" strokeWidth={1.75} aria-hidden />
              )}
              {state === "retrying" ? "Retrying" : "Retry"}
            </button>
            {state === "failed" && <p className="text-[13px] text-muted-foreground">Still no answer. Try again in a minute.</p>}
          </div>
        )}
      </div>
    </div>
  )
}
