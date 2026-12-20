/**
 * day-progress.tsx: how many days of readings exist out of the days needed, one
 * segment per day. Used before forecasts and the ML model are ready.
 */

import { cn } from "@/lib/utils"

function Count({ days, needed }: { days: number; needed: number }) {
  return (
    <p className="readout text-[13px]">
      <span className="text-foreground">{Math.min(days, needed)}</span>
      <span className="text-muted-foreground"> of {needed} days</span>
    </p>
  )
}

export function DayProgress({ days, needed, className }: { days: number; needed: number; className?: string }) {
  return (
    <div
      className={cn("grid gap-1", className)}
      style={{ gridTemplateColumns: `repeat(${needed}, minmax(0, 1fr))` }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={needed}
      aria-valuenow={Math.min(days, needed)}
      aria-label="Days of data collected"
    >
      {Array.from({ length: needed }, (_, day) => (
        <span key={day} className={cn("h-2 rounded-[2px]", day < days ? "bg-accent" : "bg-muted")} />
      ))}
    </div>
  )
}

DayProgress.Count = Count
