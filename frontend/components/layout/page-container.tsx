/**
 * page-container.tsx: the standard centred width and padding for content pages
 * (everything except the full-screen Live map).
 */

import { cn } from "@/lib/utils"

export function PageContainer({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:pt-12", className)}>{children}</div>
}
