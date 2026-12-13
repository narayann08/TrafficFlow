"use client"

/**
 * site-header.tsx: the logo on the left; the four main links, the live
 * status chip and the theme toggle on the right. On small screens the links move to a second, scrollable row.
 */

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Logo } from "@/components/brand/logo"
import { StatusChip } from "@/components/layout/status-chip"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { cn } from "@/lib/utils"

const NAV_LINKS = [
  { href: "/", label: "Live" },
  { href: "/plan", label: "Plan" },
  { href: "/model", label: "How it works" },
  { href: "/about", label: "About" },
]

/** "Live" also stays active on junction pages, which you reach from the live map. */
function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" || pathname.startsWith("/hotspots") : pathname.startsWith(href)
}

export function SiteHeader() {
  const pathname = usePathname()
  return (
    <header className="sticky top-0 z-[1100] border-b border-border bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-3 sm:px-6">
        <Link href="/" aria-label="TrafficFlow home">
          <Logo />
        </Link>
        <div className="ml-auto flex items-center gap-2 md:order-last md:ml-3">
          <StatusChip />
          <ThemeToggle />
        </div>
        <nav className="-mx-2 flex w-full gap-1 overflow-x-auto md:mx-0 md:ml-auto md:w-auto" aria-label="Main">
          {NAV_LINKS.map((link) => {
            const active = isActive(pathname, link.href)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-[10px] px-3 py-1.5 text-[15px] font-medium transition-colors",
                  active ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
