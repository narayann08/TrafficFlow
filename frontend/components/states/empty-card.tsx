/**
 * empty-card.tsx: friendly explanation when the API answered but has no data yet.
 */

import { Inbox } from "lucide-react"
import { cn } from "@/lib/utils"

export function EmptyCard({ title, message, className }: { title: string; message: string; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-dashed border-border bg-card/50 p-5", className)}>
      <div className="flex items-start gap-3">
        <Inbox className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-sm text-muted-foreground">{message}</p>
        </div>
      </div>
    </div>
  )
}
