/**
 * chart-tooltip.tsx: the one look for every chart's hover card: a small card
 * with the time on top and the values as mono readouts.
 */

import { cn } from "@/lib/utils"

export function ChartTooltip({ title, children, className }: { title: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-40 rounded-[10px] border border-border bg-card px-3 py-2.5 text-[12px] shadow-[var(--shadow-float)]", className)}>
      <p className="readout text-muted-foreground">{title}</p>
      <div className="mt-1.5 space-y-1">{children}</div>
    </div>
  )
}

/** One "label ......... value" line inside a ChartTooltip. */
export function TooltipRow({ label, value }: { label: React.ReactNode; value: React.ReactNode }) {
  return (
    <p className="flex items-center justify-between gap-4">
      <span className="text-soft">{label}</span>
      <span className="readout text-foreground">{value}</span>
    </p>
  )
}

/** Shared axis styling: muted mono labels, no lines. */
export const AXIS_PROPS = {
  stroke: "var(--muted-foreground)",
  fontSize: 11,
  fontFamily: "var(--font-geist-mono)",
  tickLine: false,
  axisLine: false,
} as const
