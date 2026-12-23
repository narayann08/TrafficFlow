"use client"

/**
 * toaster.tsx: short confirmations in the bottom corner ("Starred Dudheshwar
 * Circle", "New readings for 18:00"). Toasts stack: the newest in front, older
 * ones peek out behind it; pointing at the stack fans it out so each can be
 * read, and pauses the timers. Call toast() from anywhere.
 */

import { X } from "lucide-react"
import { useEffect, useState, useSyncExternalStore } from "react"
import { cn } from "@/lib/utils"

export interface ToastInput {
  title: string
  description?: string
  action?: { label: string; onClick: () => void }
}

interface Toast extends ToastInput {
  id: number
}

const LIFETIME_MS = 4_500
const MAX_SHOWN = 3
const PEEK_PX = 8 // how far each older toast shows above the one in front
const FAN_GAP_PX = 8

let toasts: Toast[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())

export function toast(input: ToastInput): void {
  toasts = [...toasts, { ...input, id: nextId++ }].slice(-MAX_SHOWN)
  emit()
}

function dismiss(id: number) {
  toasts = toasts.filter((item) => item.id !== id)
  emit()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const EMPTY: Toast[] = []

function ToastCard({ item, paused }: { item: Toast; paused: boolean }) {
  useEffect(() => {
    if (paused) return
    const timer = setTimeout(() => dismiss(item.id), LIFETIME_MS)
    return () => clearTimeout(timer)
  }, [item.id, paused])

  return (
    <div className="animate-pop flex w-full items-start gap-3 rounded-[12px] border border-border bg-card p-3 pl-4 shadow-[var(--shadow-float)]">
      <div className="min-w-0 flex-1 py-0.5">
        <p className="text-sm font-medium">{item.title}</p>
        {item.description && <p className="mt-0.5 text-[13px] text-muted-foreground">{item.description}</p>}
      </div>
      {item.action && (
        <button
          type="button"
          onClick={() => {
            item.action?.onClick()
            dismiss(item.id)
          }}
          className="btn btn-secondary h-8 px-3 text-[13px]"
        >
          {item.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => dismiss(item.id)}
        aria-label="Dismiss"
        className="grid size-8 shrink-0 place-items-center rounded-[6px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <X className="size-4" strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  )
}

export function Toaster() {
  const items = useSyncExternalStore(subscribe, () => toasts, () => EMPTY)
  const [isFanned, setIsFanned] = useState(false)
  const [heights, setHeights] = useState<Record<number, number>>({})
  const heightOf = (id: number) => heights[id] ?? 64
  const fanned = isFanned && items.length > 0

  // newest first: index 0 is in front
  const ordered = [...items].reverse()
  const frontHeight = ordered[0] ? heightOf(ordered[0].id) : 0

  const placed = ordered.map((item, index) => {
    const above = ordered.slice(0, index).reduce((sum, other) => sum + heightOf(other.id) + FAN_GAP_PX, 0)
    return { item, index, y: fanned ? -above : -index * PEEK_PX }
  })
  const offset = ordered.reduce((sum, item) => sum + heightOf(item.id) + FAN_GAP_PX, 0)
  const stackHeight = fanned ? Math.max(offset - FAN_GAP_PX, 0) : frontHeight + (ordered.length - 1) * PEEK_PX

  return (
    <section
      aria-label="Notifications"
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 z-[1200] sm:left-auto sm:w-[360px]"
    >
      <div
        className="pointer-events-auto relative transition-[height] duration-200"
        style={{ height: items.length ? stackHeight : 0 }}
        onMouseEnter={() => setIsFanned(true)}
        onMouseLeave={() => setIsFanned(false)}
        onFocus={() => setIsFanned(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setIsFanned(false)
        }}
      >
        {placed.map(({ item, index, y }) => (
          <div
            key={item.id}
            ref={(node) => {
              const height = node?.offsetHeight
              if (height && heights[item.id] !== height) {
                setHeights((old) => {
                  const activeIds = new Set(items.map((entry) => entry.id))
                  const next: Record<number, number> = {}
                  for (const [key, val] of Object.entries(old)) {
                    if (activeIds.has(Number(key))) next[Number(key)] = val
                  }
                  next[item.id] = height
                  return next
                })
              }
            }}
            className={cn(
              "absolute right-0 bottom-0 left-0 origin-bottom transition-[transform,opacity] duration-200 ease-[var(--ease-out)] motion-reduce:transition-none",
              !fanned && index > 0 && "[&>div]:pointer-events-none",
            )}
            style={{
              zIndex: MAX_SHOWN - index,
              transform: `translateY(${y}px) scale(${fanned ? 1 : 1 - index * 0.04})`,
              opacity: !fanned && index > 0 ? 1 - index * 0.25 : 1,
            }}
          >
            <ToastCard item={item} paused={fanned} />
          </div>
        ))}
      </div>
    </section>
  )
}
