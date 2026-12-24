/**
 * page-container.tsx: the standard width and padding for content pages, and the
 * title block every page starts with (title, one line of lead text, optional actions),
 * and the parts of a text page such as the privacy page.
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

/** A part of a page: its title on the left, the text on the right, on wide screens. */
export function PageSection({ title, id, children }: { title: string; id: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="grid scroll-mt-24 gap-4 border-t border-border pt-10 md:grid-cols-[280px_minmax(0,1fr)] md:gap-10">
      <h2 id={`${id}-title`} className="display text-[24px]">
        {title}
      </h2>
      <div className="max-w-2xl">{children}</div>
    </section>
  )
}

/** A part that is only paragraphs and plain lists. */
export function TextSection({ children, ...part }: React.ComponentProps<typeof PageSection>) {
  return (
    <PageSection {...part}>
      <div className="space-y-4 text-[15px] leading-7 text-soft">{children}</div>
    </PageSection>
  )
}
