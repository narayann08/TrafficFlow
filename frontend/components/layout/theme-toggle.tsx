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

const SPREAD_MS = 700

/** Radius that reaches the page corner farthest from the click point. */
function farthestCornerPx(x: number, y: number): number {
  return Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
}

/** Grow the new theme's snapshot from a circle at (x, y) to the whole screen. */
function spreadFrom(x: number, y: number): void {
  const radius = farthestCornerPx(x, y)
  document.documentElement.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
    { duration: SPREAD_MS, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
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
    transition.ready.then(() => spreadFrom(left + width / 2, top + height / 2))
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch between light and dark mode"
      title="Switch between light and dark mode"
      className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
    >
      <Moon className="size-4 dark:hidden" aria-hidden />
      <Sun className="hidden size-4 dark:block" aria-hidden />
    </button>
  )
}
