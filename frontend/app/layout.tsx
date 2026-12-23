/**
 * layout.tsx: fonts, the toast stack, and the shared
 * header + footer around every page. Pages decide their own width (PageContainer or full-bleed).
 */

import type { Metadata, Viewport } from "next"
import { Overpass } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { Toaster } from "@/components/ui/toaster"
import "./globals.css"

// Overpass: an open font drawn from Highway Gothic, the lettering of road signs.
// One family for everything; changing figures use its tabular digits.
const overpass = Overpass({ subsets: ["latin"], variable: "--font-overpass" })

const DESCRIPTION =
  "Live congestion at 40 busy Ahmedabad junctions from real TomTom readings, typical-week patterns, 7-day forecasts, and a best-time-to-leave planner."

export const metadata: Metadata = {
  title: {
    default: "TrafficFlow | Live traffic & forecasts in Ahmedabad",
    template: "%s | TrafficFlow",
  },
  description: DESCRIPTION,
  keywords: ["traffic", "Ahmedabad", "congestion", "live traffic", "traffic forecast", "trip planner"],
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "TrafficFlow",
    title: "TrafficFlow: live traffic and forecasts for Ahmedabad",
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary",
    title: "TrafficFlow: live traffic and forecasts for Ahmedabad",
    description: DESCRIPTION,
  },
}

export const viewport: Viewport = {
  themeColor: "#f7f7f8",
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={overpass.variable}>
      <body className="flex min-h-dvh flex-col bg-background font-sans text-[15px] text-foreground antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[1300] focus:rounded-[8px] focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-[var(--shadow-float)]"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main-content" className="flex-1">
          {children}
        </main>
        <SiteFooter />
        <Toaster />
        {/* Vercel's visit counter: its script exists only on Vercel, which sets VERCEL */}
        {process.env.VERCEL && <Analytics />}
      </body>
    </html>
  )
}
