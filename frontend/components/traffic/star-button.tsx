"use client"

/**
 * star-button.tsx: keeps a junction at the top of the Live page's list, and says
 * so in a toast (with Undo). Never put it inside a link: place it beside one.
 */

import { Star } from "lucide-react"
import { toast } from "@/components/ui/toaster"
import { useStarred } from "@/hooks/use-starred"
import { cn } from "@/lib/utils"

export function StarButton({ id, name, className }: { id: string; name: string; className?: string }) {
  const { starredIds, toggleStar } = useStarred()
  const isStarred = starredIds.includes(id)

  function toggle() {
    toggleStar(id)
    toast(
      isStarred
        ? { title: `Unstarred ${name}`, action: { label: "Undo", onClick: () => toggleStar(id) } }
        : {
            title: `Starred ${name}`,
            description: "It stays at the top of the live list on this device",
            action: { label: "Undo", onClick: () => toggleStar(id) },
          },
    )
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isStarred}
      aria-label={`Star ${name}`}
      title={isStarred ? "Unstar this junction" : "Keep at the top of the list"}
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-[8px] transition-colors duration-150 hover:bg-muted",
        isStarred ? "text-accent" : "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      <Star className={cn("size-4", isStarred && "fill-current")} strokeWidth={1.75} aria-hidden />
    </button>
  )
}
