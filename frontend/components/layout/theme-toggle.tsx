"use client"

/**
 * theme-toggle.tsx: the sun / moon button in the header that switches between
 * the light (default) and dark theme. next-themes remembers the choice.
 *
 * The new theme spreads across the page as a growing circle that starts at the
 * button (View Transitions API). Browsers without it, and visitors who prefer
 * reduced motion, get an instant switch instead.
 *
 * Which icon shows is decided by CSS (the .dark class), so the server-rendered
 * button never disagrees with the browser.
 */

import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { flushSync } from "react-dom"

const SPREAD_MS = 240

/** Radius that reaches the page corner farthest from the click point. */
function farthestCornerPx(x: number, y: number): number {
  return Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
}

/** Grow the new theme's snapshot from a circle at (x, y) to the whole screen. */
function spreadFrom(x: number, y: number): void {
  const radius = farthestCornerPx(x, y)
  document.documentElement.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
    { duration: SPREAD_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::view-transition-new(root)" },
  )
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()

  function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    const next = resolvedTheme === "dark" ? "light" : "dark"
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (!document.startViewTransition || reduceMotion) {
      setTheme(next)
      return
    }
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    const transition = document.startViewTransition(() => {
      // Switch the class right away so the "new" snapshot is already in the new theme.
      document.documentElement.classList.toggle("dark", next === "dark")
      document.documentElement.classList.toggle("light", next === "light")
      flushSync(() => setTheme(next))
    })
    transition.ready
      .then(() => spreadFrom(left + width / 2, top + height / 2))
      .catch(() => {})
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch between light and dark mode"
      title="Switch between light and dark mode"
      className="btn btn-ghost btn-icon h-9 w-9 shrink-0"
    >
      <Moon className="size-[18px] dark:hidden" strokeWidth={1.75} aria-hidden />
      <Sun className="hidden size-[18px] dark:block" strokeWidth={1.75} aria-hidden />
    </button>
  )
}
