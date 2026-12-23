"use client"

/**
 * segmented.tsx: the one picker for "choose one of a few" (time range, forecast
 * day, trip day). A raised thumb slides to the chosen option, so the change is
 * visible. Arrow keys move the choice, like a radio group. When the options are
 * wider than the space (phones), the row scrolls, a soft fade on the cut-off side
 * shows there is more, and the chosen option is kept in view.
 */

import { useLayoutEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

export interface SegmentOption<T extends string | number> {
  value: T
  label: string
}

const FADE_PX = 48

/** Fades the row's edge wherever options are cut off, so a phone shows the row scrolls. */
function fadeMask(hidden: { left: boolean; right: boolean }): React.CSSProperties | undefined {
  if (!hidden.left && !hidden.right) return undefined
  const mask = `linear-gradient(to right, ${hidden.left ? `transparent, black ${FADE_PX}px` : "black"}, ${hidden.right ? `black calc(100% - ${FADE_PX}px), transparent` : "black"})`
  return { maskImage: mask, WebkitMaskImage: mask }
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
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null)
  const [hidden, setHidden] = useState({ left: false, right: false })

  function measureOverflow() {
    const scroller = scrollerRef.current
    if (!scroller) return
    const left = scroller.scrollLeft > 1
    const right = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1
    setHidden((was) => (was.left === left && was.right === right ? was : { left, right }))
  }
  const index = options.findIndex((option) => option.value === value)

  useLayoutEffect(() => {
    const list = listRef.current
    const button = list?.querySelectorAll<HTMLButtonElement>("[role=radio]")[index]
    if (!list || !button) return
    const measure = () => {
      setThumb({ left: button.offsetLeft, width: button.offsetWidth })
      measureOverflow()
    }
    measure()
    // keep the chosen option in view inside the row, without scrolling the page
    const scroller = scrollerRef.current
    if (scroller && scroller.scrollWidth > scroller.clientWidth) {
      const target = button.offsetLeft - (scroller.clientWidth - button.offsetWidth) / 2
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      scroller.scrollTo({ left: target, behavior: smooth ? "smooth" : "auto" })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    if (scroller) observer.observe(scroller)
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
    <div
      ref={scrollerRef}
      onScroll={measureOverflow}
      className={cn("scrollbar-none max-w-full overflow-x-auto", className)}
      style={fadeMask(hidden)}
    >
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
                "relative z-[1] whitespace-nowrap rounded-[6px] font-medium transition-colors duration-150 pointer-coarse:h-10",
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
