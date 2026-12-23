"use client"

/**
 * junction-picker.tsx: choose up to 3 junctions for a trip. The chosen ones show
 * as removable chips; a search field below opens a filtered list (arrow keys,
 * Enter to add, Escape to close), following the ARIA combobox pattern. With the
 * most chosen, the field gives way to a note saying how to change them.
 */

import { ArrowDown, ArrowUp, Search, X } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import { matchesSearch } from "@/lib/search"
import type { LiveHotspot } from "@/lib/types"
import { cn } from "@/lib/utils"

type Junction = Pick<LiveHotspot, "id" | "name" | "name_gu" | "area">

export function JunctionPicker({
  junctions,
  chosen,
  max,
  onChange,
  labelId,
}: {
  junctions: Junction[]
  chosen: string[]
  max: number
  onChange: (ids: string[]) => void
  labelId: string
}) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [query, setQuery] = useState("")
  const [isOpen, setIsOpen] = useState(false)
  const [active, setActive] = useState(0)

  const byId = new Map(junctions.map((junction) => [junction.id, junction]))
  const canAdd = chosen.length < max
  const options = junctions.filter((junction) => !chosen.includes(junction.id) && matchesSearch(junction, query))
  const activeIndex = Math.min(active, Math.max(0, options.length - 1))

  useEffect(() => {
    if (!isOpen) return
    const item = listRef.current?.children[activeIndex] as HTMLElement | undefined
    item?.scrollIntoView({ block: "nearest" })
  }, [activeIndex, isOpen])

  function add(id: string) {
    onChange([...chosen, id])
    setQuery("")
    setActive(0)
    if (chosen.length + 1 >= max) setIsOpen(false)
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      setIsOpen(true)
      const step = event.key === "ArrowDown" ? 1 : -1
      setActive((activeIndex + step + options.length) % Math.max(1, options.length))
    } else if (event.key === "Enter") {
      event.preventDefault()
      if (isOpen && options[activeIndex]) add(options[activeIndex].id)
    } else if (event.key === "Escape") {
      setIsOpen(false)
    } else if (event.key === "Backspace" && query === "" && chosen.length > 0 && !event.repeat) {
      // not while the key is held to clear the search text
      onChange(chosen.slice(0, -1))
    }
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= chosen.length) return
    const next = [...chosen]
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next)
  }

  return (
    <div className="space-y-3">
      {chosen.length > 0 && (
        <ol className="space-y-2" aria-label="Your route, in order">
          {chosen.map((id, index) => (
            <li key={id} className="flex min-h-10 items-center gap-2 rounded-[8px] bg-muted pr-1 pl-3 text-sm">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-card text-[11px] font-semibold text-soft" aria-hidden>
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 py-1 leading-[18px] font-semibold sm:flex-none">{byId.get(id)?.name}</span>
              <span className="hidden min-w-0 flex-1 truncate text-[12px] text-muted-foreground sm:block">{byId.get(id)?.area}</span>
              <span className="ml-auto flex shrink-0 items-center">
                {chosen.length > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                      className="grid size-7 place-items-center pointer-coarse:size-10 rounded-[6px] text-muted-foreground transition-colors hover:bg-card hover:text-foreground disabled:opacity-35"
                      aria-label={`Move ${byId.get(id)?.name} earlier`}
                    >
                      <ArrowUp className="size-3.5" strokeWidth={1.75} aria-hidden />
                    </button>
                    <button
                      type="button"
                      disabled={index === chosen.length - 1}
                      onClick={() => move(index, 1)}
                      className="grid size-7 place-items-center pointer-coarse:size-10 rounded-[6px] text-muted-foreground transition-colors hover:bg-card hover:text-foreground disabled:opacity-35"
                      aria-label={`Move ${byId.get(id)?.name} later`}
                    >
                      <ArrowDown className="size-3.5" strokeWidth={1.75} aria-hidden />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onChange(chosen.filter((other) => other !== id))}
                  className="grid size-8 place-items-center pointer-coarse:size-10 rounded-[6px] text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
                  aria-label={`Remove ${byId.get(id)?.name}`}
                >
                  <X className="size-4" strokeWidth={1.75} aria-hidden />
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}

      {canAdd ? (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} aria-hidden />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-labelledby={labelId}
            aria-expanded={isOpen}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={isOpen && options[activeIndex] ? `${listId}-${options[activeIndex].id}` : undefined}
            value={query}
            placeholder={chosen.length ? "Add another junction" : "Search a junction or area"}
            autoComplete="off"
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
              setIsOpen(true)
            }}
            onFocus={() => setIsOpen(true)}
            onBlur={() => setIsOpen(false)}
            onKeyDown={onKeyDown}
            className="field pl-9"
          />
          {isOpen && (
            <ul
              ref={listRef}
              id={listId}
              role="listbox"
              tabIndex={-1} // a scrolling list is a Tab stop of its own, but this one closes when the field loses focus
              // Prevents clicking the dropdown scrollbar from blurring the input and closing the list.
              onMouseDown={(event) => event.preventDefault()}
              className="animate-pop absolute inset-x-0 top-full z-20 mt-2 max-h-72 overflow-y-auto rounded-[12px] border border-border bg-card p-1 shadow-[var(--shadow-float)]"
            >
              {options.length === 0 && <li className="px-3 py-3 text-[13px] text-muted-foreground">No junction matches that</li>}
              {options.map((junction, index) => (
                <li
                  key={junction.id}
                  id={`${listId}-${junction.id}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  // mousedown, not click: it fires before the input's blur closes the list
                  onMouseDown={(event) => {
                    event.preventDefault()
                    add(junction.id)
                  }}
                  onMouseMove={() => setActive(index)}
                  className={cn(
                    "flex h-10 cursor-pointer items-center justify-between gap-3 rounded-[8px] px-3 text-sm",
                    index === activeIndex && "bg-muted",
                  )}
                >
                  <span className="min-w-0 truncate">{junction.name}</span>
                  <span className="min-w-0 flex-1 truncate text-right text-[12px] text-muted-foreground">{junction.area}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="text-[13px] text-muted-foreground">That&apos;s the most. Remove one to change the route.</p>
      )}
    </div>
  )
}
