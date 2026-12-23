"use client"

/**
 * site-header.tsx: the logo on the left; the three main links and the data
 * status on the right. On phones the links fold into one menu button. The line
 * under it shows only once the page is scrolled, when something passes beneath it.
 */

import { Menu, X } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { Logo } from "@/components/brand/logo"
import { StatusChip } from "@/components/layout/status-chip"
import { cn } from "@/lib/utils"

const NAV_LINKS = [
  { href: "/", label: "Live" },
  { href: "/plan", label: "Plan" },
  { href: "/model", label: "How it works" },
]

/** "Live" also stays active on junction pages, which you reach from the live map. */
function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" || pathname.startsWith("/hotspots") : pathname.startsWith(href)
}

function onScroll(notify: () => void) {
  window.addEventListener("scroll", notify, { passive: true })
  return () => window.removeEventListener("scroll", notify)
}

/** Whether the page has moved from its top. */
function useIsScrolled(): boolean {
  return useSyncExternalStore(onScroll, () => window.scrollY > 0, () => false)
}

export function SiteHeader() {
  const pathname = usePathname()
  const isScrolled = useIsScrolled()
  const [openedAtPath, setOpenedAtPath] = useState<string | null>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const isMenuOpen = openedAtPath === pathname

  useEffect(() => {
    if (!isMenuOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenedAtPath(null)
        menuButtonRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", onKey)
    }
  }, [isMenuOpen])

  return (
    <header
      className={cn(
        "sticky top-0 z-[1100] border-b bg-background/85 backdrop-blur-md transition-[border-color] duration-150",
        isScrolled ? "border-border" : "border-transparent",
      )}
    >
      <div className="shell flex h-14 items-center gap-2">
        <Link href="/" aria-label="TrafficFlow home" className="-ml-1 rounded-[8px] p-1">
          <Logo />
        </Link>

        <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV_LINKS.map((link) => {
            const active = isActive(pathname, link.href)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-8 items-center rounded-[8px] px-3 text-sm font-medium transition-colors duration-150",
                  active ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <StatusChip />
          <button
            ref={menuButtonRef}
            type="button"
            className="btn btn-ghost btn-icon h-9 w-9 md:hidden"
            aria-expanded={isMenuOpen}
            aria-controls="phone-menu"
            aria-label={isMenuOpen ? "Close menu" : "Open menu"}
            onClick={() => setOpenedAtPath(isMenuOpen ? null : pathname)}
          >
            {isMenuOpen ? <X className="size-[18px]" strokeWidth={1.75} /> : <Menu className="size-[18px]" strokeWidth={1.75} />}
          </button>
        </div>
      </div>

      {isMenuOpen && (
        <>
          <div
            className="fixed inset-x-0 top-14 bottom-0 z-[-1] bg-foreground/15 backdrop-blur-[1px] md:hidden"
            aria-hidden
            onClick={() => setOpenedAtPath(null)}
          />
          <nav id="phone-menu" aria-label="Main" className="animate-pop border-t border-border bg-background shadow-[var(--shadow-float)] md:hidden">
            <ul className="shell grid gap-1 py-3">
              {NAV_LINKS.map((link) => {
                const active = isActive(pathname, link.href)
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      onClick={() => setOpenedAtPath(null)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-11 items-center rounded-[8px] px-3 text-[15px] font-medium transition-colors hover:bg-muted/70",
                        active ? "bg-muted text-foreground" : "text-soft",
                      )}
                    >
                      {link.label}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
        </>
      )}
    </header>
  )
}
