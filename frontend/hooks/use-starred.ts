/**
 * use-starred.ts: the junctions this visitor starred.
 *
 * Saved in localStorage, so they stay on this device and need no account. Every
 * star button and list on the page reads the same value, and other open tabs follow.
 */

import { useCallback, useMemo, useSyncExternalStore } from "react"

const STORAGE_KEY = "trafficflow.starred"
const EMPTY = "[]"

const listeners = new Set<() => void>()
let unsaved: string | null = null // used when the browser blocks localStorage

function read(): string {
  if (unsaved !== null) return unsaved
  try {
    return localStorage.getItem(STORAGE_KEY) ?? EMPTY
  } catch {
    return EMPTY
  }
}

function write(ids: string[]) {
  const text = JSON.stringify(ids)
  try {
    localStorage.setItem(STORAGE_KEY, text)
    unsaved = null
  } catch {
    unsaved = text // the star still works until the page is closed
  }
  listeners.forEach((listener) => listener())
}

function parse(text: string): string[] {
  try {
    const value: unknown = JSON.parse(text)
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : []
  } catch {
    return []
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

export function useStarred() {
  const text = useSyncExternalStore(subscribe, read, () => EMPTY)
  const starredIds = useMemo(() => parse(text), [text])
  const setStarred = useCallback((id: string, starred: boolean) => {
    const ids = parse(read())
    const has = ids.includes(id)
    if (starred && !has) write([...ids, id])
    else if (!starred && has) write(ids.filter((other) => other !== id))
  }, [])
  const toggleStar = useCallback((id: string) => {
    const ids = parse(read())
    write(ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id])
  }, [])
  return { starredIds, toggleStar, setStarred }
}
