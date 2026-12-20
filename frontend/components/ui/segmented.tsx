"use client"

/**
 * segmented.tsx: the one picker for "choose one of a few" (time range, forecast
 * day, trip day). A raised thumb slides to the chosen option, so the change is
 * visible. Arrow keys move the choice, like a radio group.
 */

import { useLayoutEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

export interface SegmentOption<T extends string | number> {
  value: T
  label: string
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  className,
  size = "md",
}: {
  options: SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  className?: string
  size?: "sm" | "md"
}) {
  const listRef = useRef<HTMLDivElement>(null)
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null)
  const index = options.findIndex((option) => option.value === value)

  useLayoutEffect(() => {
    const list = listRef.current
    const button = list?.querySelectorAll<HTMLButtonElement>("[role=radio]")[index]
    if (!list || !button) return
    const measure = () => setThumb({ left: button.offsetLeft, width: button.offsetWidth })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    return () => observer.disconnect()
  }, [index, options.length])

  function onKeyDown(event: React.KeyboardEvent) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (index + step + options.length) % options.length
    onChange(options[next].value)
    listRef.current?.querySelectorAll<HTMLButtonElement>("[role=radio]")[next]?.focus()
  }

  return (
    <div className={cn("scrollbar-none max-w-full overflow-x-auto", className)}>
      <div
        ref={listRef}
        role="radiogroup"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="relative inline-flex rounded-[10px] bg-muted p-1"
      >
        {thumb && (
          <span
            aria-hidden
            className="absolute top-1 bottom-1 rounded-[6px] bg-card shadow-[0_1px_2px_rgb(0_0_0/0.08)] ring-1 ring-border transition-[transform,width] duration-200 ease-[var(--ease-out)] motion-reduce:transition-none"
            style={{ width: thumb.width, transform: `translateX(${thumb.left - 4}px)`, left: 4 }}
          />
        )}
        {options.map((option, optionIndex) => {
          const isOn = optionIndex === index
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isOn}
              tabIndex={isOn ? 0 : -1}
              onClick={() => onChange(option.value)}
              className={cn(
                "relative z-[1] whitespace-nowrap rounded-[6px] font-medium transition-colors duration-150",
                size === "sm" ? "h-7 px-3 text-[13px]" : "h-8 px-3.5 text-sm",
                isOn ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
