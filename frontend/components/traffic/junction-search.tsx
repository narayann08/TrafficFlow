"use client"

/**
 * junction-search.tsx: the search box above the live map. Typing narrows the list
 * and the map together; Enter opens the first match, Escape clears. "/" also focuses it
 * from anywhere on the page. The page holds the text.
 */

import { Search, X } from "lucide-react"
import { useEffect, useRef } from "react"

interface JunctionSearchProps {
  query: string
  onQueryChange: (query: string) => void
  onOpenFirst: () => void
  matchCount: number
  totalCount: number
}

export function JunctionSearch({ query, onQueryChange, onOpenFirst, matchCount, totalCount }: JunctionSearchProps) {
  const isSearching = query.trim() !== ""
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]")) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    <form
      role="search"
      className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 sm:w-auto"
      onSubmit={(event) => {
        event.preventDefault()
        if (isSearching) onOpenFirst()
      }}
    >
      <p role="status" className={isSearching ? "readout order-last text-[13px] text-muted-foreground sm:order-first" : "sr-only"}>
        {isSearching ? `${matchCount} of ${totalCount} junctions` : ""}
      </p>
      <div className="relative w-full sm:w-80">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} aria-hidden />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => event.key === "Escape" && onQueryChange("")}
          aria-label="Search junctions by name or area"
          placeholder="Search junction or area"
          autoComplete="off"
          enterKeyHint="go"
          className="field pr-11 pl-9"
        />
        {query !== "" ? (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            aria-label="Clear search"
            className="absolute top-1 right-1 grid size-8 place-items-center rounded-[6px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" strokeWidth={1.75} aria-hidden />
          </button>
        ) : (
          <kbd
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-2.5 hidden size-5 -translate-y-1/2 place-items-center rounded-[4px] border border-border-strong bg-muted text-[11px] font-medium text-muted-foreground sm:grid"
          >
            /
          </kbd>
        )}
      </div>
    </form>
  )
}
