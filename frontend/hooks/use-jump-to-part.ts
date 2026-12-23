"use client"

/**
 * use-jump-to-part.ts: for links to a part of a page, such as /#live-map. The browser
 * jumps as soon as the page opens, but a part that waits for data isn't there yet, or
 * is still being pushed down. This jumps once more when the data is in.
 */

import { useEffect, useRef } from "react"

export function useJumpToPart(isReady: boolean) {
  const isDone = useRef(false)

  // someone who has started to scroll is reading: leave the page where it is
  useEffect(() => {
    const stop = () => (isDone.current = true)
    window.addEventListener("wheel", stop, { once: true, passive: true })
    window.addEventListener("touchmove", stop, { once: true, passive: true })
    return () => {
      window.removeEventListener("wheel", stop)
      window.removeEventListener("touchmove", stop)
    }
  }, [])

  useEffect(() => {
    if (!isReady || isDone.current) return
    isDone.current = true
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: "instant" })
  }, [isReady])
}
