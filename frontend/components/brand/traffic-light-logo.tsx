"use client"

/**
 * traffic-light-logo.tsx: the TrafficFlow brand mark (moved from the v1 dashboard).
 * TrafficLightLogo is the large animated version; MiniTrafficLightLogo sits in the header.
 */

import { motion } from "framer-motion"

const LAMPS = [
  { className: "bg-red-600", glow: "rgba(220, 38, 38, 0.8)" },
  { className: "bg-yellow-500", glow: "rgba(250, 204, 21, 0.8)" },
  { className: "bg-green-500", glow: "rgba(34, 197, 94, 0.8)" },
]
const BLINK_SECONDS = 2
const BLINK_STAGGER_SECONDS = 0.7

export function TrafficLightLogo({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-col gap-1 ${className}`} aria-hidden>
      <div className="relative flex h-28 w-10 flex-col gap-1 rounded-lg border-2 border-neutral-700 bg-neutral-900 p-1.5">
        <div className="absolute -top-3 left-1/2 h-3 w-3 -translate-x-1/2 rounded-t bg-neutral-800" />
        {LAMPS.map((lamp, index) => (
          <motion.div
            key={lamp.className}
            className={`flex-1 rounded-full ${lamp.className}`}
            animate={{ opacity: [0.4, 1, 0.4] }}
            transition={{
              duration: BLINK_SECONDS,
              repeat: Infinity,
              ease: "easeInOut",
              delay: index * BLINK_STAGGER_SECONDS,
            }}
            style={{ boxShadow: `0 0 10px ${lamp.glow}, inset 0 0 8px rgba(255, 255, 255, 0.3)` }}
          />
        ))}
      </div>
    </div>
  )
}

export function MiniTrafficLightLogo() {
  return (
    <div
      className="flex h-8 w-8 flex-col gap-0.5 rounded-md border border-neutral-700 bg-neutral-900 p-1"
      aria-hidden
    >
      {LAMPS.map((lamp) => (
        <div key={lamp.className} className={`flex-1 rounded-full ${lamp.className}`} style={{ boxShadow: `0 0 4px ${lamp.glow}` }} />
      ))}
    </div>
  )
}
