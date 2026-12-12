/**
 * empty-card.tsx: friendly explanation when the API answered but has no data yet.
 */

import { cn } from "@/lib/utils"

export function EmptyCard({ title, message, className }: { title: string; message: string; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-dashed border-[#b9c1d0] p-5", className)}>
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{message}</p>
    </div>
  )
}
