/**
 * empty-card.tsx: friendly explanation when the API answered but has no data yet.
 */

import { cn } from "@/lib/utils"

export function EmptyCard({ title, message, className }: { title: string; message: string; className?: string }) {
  return (
    <div className={cn("rounded-[20px] border border-dashed border-border-strong bg-card/60 p-5", className)}>
      <p className="font-semibold">{title}</p>
      <p className="mt-1.5 text-sm text-muted-foreground">{message}</p>
    </div>
  )
}
