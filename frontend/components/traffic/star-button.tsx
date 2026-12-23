"use client"

/**
 * star-button.tsx: keeps a junction at the top of the Live page's list, and says
 * so in a toast (with Undo). Never put it inside a link: place it beside one.
 */

import { Star } from "lucide-react"
import { toast } from "@/components/ui/toaster"
import { useStarred } from "@/hooks/use-starred"
import { cn } from "@/lib/utils"

/** `onSign`: white, for the blue guide sign at the top of the junction page. */
export function StarButton({ id, name, onSign = false, className }: { id: string; name: string; onSign?: boolean; className?: string }) {
  const { starredIds, toggleStar, setStarred } = useStarred()
  const isStarred = starredIds.includes(id)

  function toggle() {
    const wasStarred = isStarred
    toggleStar(id)
    toast(
      wasStarred
        ? { title: `Unstarred ${name}`, action: { label: "Undo", onClick: () => setStarred(id, true) } }
        : {
            title: `Starred ${name}`,
            description: "It stays at the top of the live list on this device",
            action: { label: "Undo", onClick: () => setStarred(id, false) },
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
        "grid size-10 shrink-0 place-items-center rounded-[8px] transition-colors duration-150",
        onSign
          ? cn("hover:bg-white/10 focus-visible:outline-white", isStarred ? "text-white" : "text-white/75 hover:text-white")
          : cn("hover:bg-muted", isStarred ? "text-accent" : "text-muted-foreground hover:text-foreground"),
        className,
      )}
    >
      <Star className={cn("size-4", isStarred && "fill-current")} strokeWidth={1.75} aria-hidden />
    </button>
  )
}
