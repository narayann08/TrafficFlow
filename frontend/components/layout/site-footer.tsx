/**
 * site-footer.tsx: the REQUIRED data attributions + disclaimer
 * (TomTom terms, Open-Meteo CC BY 4.0, OpenStreetMap ODbL).
 */

import { Logo } from "@/components/brand/logo"

const linkClass = "font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a className={linkClass} href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:px-6 md:grid-cols-[1fr_2fr]">
        <div className="space-y-2">
          <Logo />
          <p className="text-sm text-muted-foreground">Live traffic for Ahmedabad.</p>
        </div>
        <div className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <p>
            Traffic data © <ExternalLink href="https://www.tomtom.com">TomTom</ExternalLink>. Weather data by{" "}
            <ExternalLink href="https://open-meteo.com">Open-Meteo.com</ExternalLink> (
            <ExternalLink href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</ExternalLink>). Map ©{" "}
            <ExternalLink href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</ExternalLink>.
          </p>
          <p>Forecasts are estimates. Don&apos;t use this app while driving.</p>
        </div>
      </div>
    </footer>
  )
}
