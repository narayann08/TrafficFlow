"use client"

/**
 * use-on-screen.ts: whether an element is on screen, so a scene's moving traffic can
 * stop while nobody can see it.
 */

import { useEffect, useState } from "react"

export function useOnScreen(ref: React.RefObject<HTMLElement | null>): boolean {
  const [onScreen, setOnScreen] = useState(true)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting))
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return onScreen
}
