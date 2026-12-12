/**
 * logo.tsx: the TrafficFlow mark: a roundabout ("circle", as Ahmedabad names its
 * junctions) with four roads and one vehicle moving through it, plus the wordmark.
 */

import { cn } from "@/lib/utils"

const FLOW_GREEN = "#16834a"

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill="currentColor" />
      <g stroke="#ffffff" strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M16 3.5v5M16 23.5v5M3.5 16h5M23.5 16h5" />
        <circle cx="16" cy="16" r="6.5" />
      </g>
      <circle cx="20.6" cy="11.4" r="2.6" fill={FLOW_GREEN} stroke="currentColor" strokeWidth="1.2" />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 text-foreground", className)}>
      <LogoMark />
      <span className="text-lg font-extrabold tracking-[-0.03em] sm:text-xl">TrafficFlow</span>
    </span>
  )
}
