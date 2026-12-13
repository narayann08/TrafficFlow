"use client"

/**
 * star-button.tsx: keeps a junction at the top of the Live page's list. Never put
 * it inside a link: place it beside one.
 */

import { Star } from "lucide-react"
import { useStarred } from "@/hooks/use-starred"
import { cn } from "@/lib/utils"

export function StarButton({ id, name, className }: { id: string; name: string; className?: string }) {
  const { starredIds, toggleStar } = useStarred()
  const isStarred = starredIds.includes(id)
  return (
    <button
      type="button"
      onClick={() => toggleStar(id)}
      aria-pressed={isStarred}
      aria-label={`Star ${name}`}
      title={isStarred ? "Unstar this junction" : "Keep at the top of the list"}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-[10px] transition-colors hover:text-accent",
        isStarred ? "text-accent" : "text-muted-foreground",
        className,
      )}
    >
      <Star className={cn("size-4.5", isStarred && "fill-current")} aria-hidden />
    </button>
  )
}
