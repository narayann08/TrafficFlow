/**
 * site-footer.tsx: the foot of every page. What the site is, the contact address, links
 * to its parts, and the REQUIRED data credits (TomTom terms, Open-Meteo CC BY 4.0,
 * OpenStreetMap ODbL) with the safety note. Under them stands the name in big letters,
 * with a road winding through it (components/layout/road-wordmark.tsx).
 */

import Link from "next/link"
import { Logo } from "@/components/brand/logo"
import { EmailLink } from "@/components/layout/email-link"
import { RoadWordmark } from "@/components/layout/road-wordmark"

const GROUPS = [
  {
    title: "Traffic",
    links: [
      { href: "/#live-map", name: "Live map" },
      { href: "/plan", name: "Plan a trip" },
      { href: "/#levels", name: "What the levels mean" },
      { href: "/#questions", name: "Questions" },
    ],
  },
  {
    title: "How it works",
    links: [
      { href: "/model#reading", name: "How a reading is made" },
      { href: "/model#updates", name: "How often it updates" },
      { href: "/model#forecasts", name: "The forecasts" },
      { href: "/model#check", name: "Were we right?" },
      { href: "/model#limitations", name: "Limits" },
    ],
  },
  {
    title: "Data",
    links: [
      { href: "https://www.tomtom.com", name: "Traffic data © TomTom" },
      { href: "https://open-meteo.com", name: "Weather data by Open-Meteo.com" },
      { href: "https://creativecommons.org/licenses/by/4.0/", name: "Weather licence, CC BY 4.0" },
      { href: "https://www.openstreetmap.org/copyright", name: "Map © OpenStreetMap contributors" },
    ],
  },
]

const LINK = "inline-block rounded-[4px] py-1 leading-5 pointer-coarse:py-2.5 text-muted-foreground transition-colors hover:text-foreground"

function FooterLink({ href, name }: { href: string; name: string }) {
  return href.startsWith("/") ? (
    <Link href={href} className={LINK}>
      {name}
    </Link>
  ) : (
    <a href={href} target="_blank" rel="noreferrer" className={LINK}>
      {name}
    </a>
  )
}

export function SiteFooter() {
  return (
    <footer className="mt-16 overflow-hidden border-t border-border bg-card text-[14px]">
      <div className="shell grid gap-x-14 gap-y-12 pt-14 pb-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:pt-16 lg:pb-16">
        <div className="max-w-[40ch] space-y-4 leading-6">
          <Logo />
          <p className="text-muted-foreground">
            Live congestion at 40 Ahmedabad junctions, read every 30&nbsp;minutes. All times are Indian time.
          </p>
          <p className="font-semibold">Forecasts are estimates. Don&apos;t use this app while driving.</p>
          <p className="text-muted-foreground">
            Found a mistake or have a question? Write to <EmailLink />
          </p>
          <p className="flex flex-wrap items-center gap-x-5 text-[13px] text-muted-foreground">
            © 2026 TrafficFlow
            <FooterLink href="/privacy" name="Privacy" />
            <FooterLink href="/terms" name="Terms" />
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 sm:gap-x-10 lg:gap-x-16">
          {GROUPS.map((group) => (
            // on phones the credits are too long for half the width
            <div key={group.title} className="last:col-span-2 sm:last:col-span-1">
              <p className="pb-2 font-semibold">{group.title}</p>
              <ul className="space-y-1">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <FooterLink {...link} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="shell">
        <RoadWordmark />
      </div>
    </footer>
  )
}
