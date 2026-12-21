/**
 * site-footer.tsx: the REQUIRED data attributions + disclaimer
 * (TomTom terms, Open-Meteo CC BY 4.0, OpenStreetMap ODbL).
 */

import Link from "next/link"
import { Logo } from "@/components/brand/logo"

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a className="link font-normal" href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

const PAGES = [
  { href: "/", label: "Live" },
  { href: "/plan", label: "Plan" },
  { href: "/model", label: "How it works" },
  { href: "/about", label: "About" },
]

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border">
      <div className="shell grid gap-8 py-12 text-[13px] leading-5 text-muted-foreground md:grid-cols-[1fr_auto_minmax(0,380px)] md:gap-16">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs">Live congestion at 40 Ahmedabad junctions, read every 30&nbsp;minutes. All times are Indian time.</p>
        </div>
        <nav aria-label="Footer">
          <ul className="grid gap-1">
            {PAGES.map((page) => (
              <li key={page.href}>
                <Link href={page.href} className="inline-block py-1 transition-colors hover:text-foreground">
                  {page.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="space-y-3">
          <p>
            Traffic data © <ExternalLink href="https://www.tomtom.com">TomTom</ExternalLink>. Weather data by{" "}
            <ExternalLink href="https://open-meteo.com">Open-Meteo.com</ExternalLink> (
            <ExternalLink href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</ExternalLink>). Map ©{" "}
            <ExternalLink href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</ExternalLink>.
          </p>
          <p className="font-semibold text-foreground">Forecasts are estimates. Don&apos;t use this app while driving.</p>
        </div>
      </div>
    </footer>
  )
}
