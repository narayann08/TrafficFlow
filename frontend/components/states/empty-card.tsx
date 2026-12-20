/**
 * empty-card.tsx: a calm explanation when the API answered but has no data yet,
 * or when the visitor still has to choose something.
 */

import { Inbox, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

export function EmptyCard({
  title,
  message,
  className,
  icon: Icon = Inbox,
  children,
}: {
  title: string
  message: string
  className?: string
  icon?: LucideIcon
  children?: React.ReactNode
}) {
  return (
    <div className={cn("flex flex-col items-start rounded-[16px] border border-dashed border-border-strong p-6", className)}>
      <span className="grid size-9 place-items-center rounded-[8px] bg-muted text-muted-foreground">
        <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
      </span>
      <p className="mt-4 font-semibold">{title}</p>
      <p className="mt-1 max-w-md text-sm leading-6 text-soft">{message}</p>
      {children}
    </div>
  )
}
