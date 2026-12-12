"use client"

/**
 * site-header.tsx: logo, the four main links and the live health badge.
 * On small screens the links move to a second row so nothing is hidden.
 */

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Logo } from "@/components/brand/logo"
import { HealthBadge } from "@/components/layout/health-badge"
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
    <header className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 md:gap-x-8 sm:px-6">
        <Link href="/" aria-label="TrafficFlow home">
          <Logo />
        </Link>
        <nav className="order-last -mx-2 flex w-full overflow-x-auto overflow-y-hidden md:order-none md:mr-auto md:w-auto md:overflow-visible" aria-label="Main">
          {NAV_LINKS.map((link) => {
            const active = isActive(pathname, link.href)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative whitespace-nowrap px-2.5 py-2 text-[15px] font-semibold transition-colors",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {link.label}
                {active && <span className="absolute inset-x-2.5 bottom-0 h-[3px] rounded-full bg-foreground" />}
              </Link>
            )
          })}
        </nav>
        <HealthBadge />
      </div>
    </header>
  )
}
