/**
 * page-container.tsx: the standard width and padding for content pages, and the
 * title block every page starts with (title, one line of lead text, optional actions).
 */

import { cn } from "@/lib/utils"

export function PageContainer({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("shell pt-10 pb-8 lg:pt-16", className)}>{children}</div>
}

export function PageHeader({
  title,
  lead,
  children,
  className,
}: {
  title: React.ReactNode
  lead?: React.ReactNode
  children?: React.ReactNode // actions, at the right on wide screens
  className?: string
}) {
  return (
    <div className={cn("animate-rise flex flex-wrap items-end justify-between gap-x-8 gap-y-6", className)}>
      <div className="max-w-3xl">
        <h1 className="display text-[36px] text-balance sm:text-[48px]">{title}</h1>
        {lead && <p className="mt-4 max-w-2xl text-[17px] leading-7 text-pretty text-soft">{lead}</p>}
      </div>
      {children}
    </div>
  )
}
