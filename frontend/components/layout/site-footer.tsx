/**
 * site-footer.tsx: the REQUIRED data attributions + disclaimer
 * (TomTom terms, Open-Meteo CC BY 4.0, OpenStreetMap ODbL).
 */

import { Logo } from "@/components/brand/logo"

const linkClass = "text-foreground underline decoration-foreground/25 underline-offset-4 hover:decoration-accent"

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a className={linkClass} href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto grid max-w-[1400px] gap-6 px-4 py-10 text-[13px] leading-relaxed text-muted-foreground sm:px-6 md:grid-cols-[1fr_auto] md:items-end">
        <div className="space-y-2">
          <Logo />
          <p className="max-w-sm">Live congestion at Ahmedabad&apos;s busiest junctions, from real readings.</p>
        </div>
        <div className="space-y-1 md:text-right">
          <p>
            Traffic data © <ExternalLink href="https://www.tomtom.com">TomTom</ExternalLink>. Weather data by{" "}
            <ExternalLink href="https://open-meteo.com">Open-Meteo.com</ExternalLink> (
            <ExternalLink href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</ExternalLink>). Map ©{" "}
            <ExternalLink href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</ExternalLink>.
          </p>
          <p className="font-medium text-foreground">Forecasts are estimates. Don&apos;t use this app while driving.</p>
        </div>
      </div>
    </footer>
  )
}
