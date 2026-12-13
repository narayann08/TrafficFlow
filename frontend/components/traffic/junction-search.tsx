"use client"

/**
 * junction-search.tsx: the search box above the live map. Typing narrows the list
 * and the map together; Enter opens the first match. The page holds the text.
 */

import { Search, X } from "lucide-react"

interface JunctionSearchProps {
  query: string
  onQueryChange: (query: string) => void
  onOpenFirst: () => void
  matchCount: number
  totalCount: number
}

export function JunctionSearch({ query, onQueryChange, onOpenFirst, matchCount, totalCount }: JunctionSearchProps) {
  const isSearching = query.trim() !== ""
  return (
    <form
      role="search"
      className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (isSearching) onOpenFirst()
      }}
    >
      <div className="relative w-full sm:max-w-md">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        {/* 16px text: anything smaller makes iPhones zoom in on focus */}
        <input
          type="text"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => event.key === "Escape" && onQueryChange("")}
          aria-label="Search junctions by name or area"
          placeholder="Search a junction or area"
          autoComplete="off"
          enterKeyHint="go"
          className="h-12 w-full rounded-[10px] border border-border-strong bg-card pl-11 pr-12 text-base placeholder:text-muted-foreground"
        />
        {query !== "" && (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            aria-label="Clear search"
            className="absolute right-0.5 top-0.5 grid size-11 place-items-center rounded-[10px] text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      <p role="status" className="readout text-sm text-muted-foreground">
        {isSearching && `${matchCount} of ${totalCount} junctions`}
      </p>
    </form>
  )
}
