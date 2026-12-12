"use client"

/**
 * site-header.tsx: logo, the four main links and the live health badge.
 * On small screens the links move to a second row so nothing is hidden.
 */

import Link from "next/link"
import { usePathname } from "next/navigation"
import { MiniTrafficLightLogo } from "@/components/brand/traffic-light-logo"
import { HealthBadge } from "@/components/layout/health-badge"
import { cn } from "@/lib/utils"

const NAV_LINKS = [
  { href: "/", label: "Live" },
  { href: "/plan", label: "Plan" },
  { href: "/model", label: "How it works" },
  { href: "/about", label: "About" },
]

/** "/" is only active on the home page; other links also match their sub-pages. */
function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" || pathname.startsWith("/hotspots") : pathname.startsWith(href)
}

export function SiteHeader() {
  const pathname = usePathname()
  return (
    <header className="sticky top-0 z-50 border-b border-border/50 bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-3">
          <MiniTrafficLightLogo />
          <span className="text-lg font-bold tracking-tight">TrafficFlow</span>
        </Link>
        <nav className="order-last flex w-full gap-1 overflow-x-auto md:order-none md:w-auto" aria-label="Main">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors",
                isActive(pathname, link.href)
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <HealthBadge />
      </div>
    </header>
  )
}
