/**
 * layout.tsx: font, theme, and the shared header + footer around every page.
 */

import type { Metadata, Viewport } from "next"
import { Overpass } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import "./globals.css"

// Overpass descends from Highway Gothic, the lettering of road signs.
const overpass = Overpass({ subsets: ["latin"], variable: "--font-overpass" })

const FAVICON_SVG =
  'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="%2315204a"/><g stroke="white" stroke-width="3" stroke-linecap="round" fill="none"><path d="M16 3.5v5M16 23.5v5M3.5 16h5M23.5 16h5"/><circle cx="16" cy="16" r="6.5"/></g><circle cx="20.6" cy="11.4" r="2.6" fill="%2316834a"/></svg>'

export const metadata: Metadata = {
  title: "TrafficFlow | Live traffic in Ahmedabad",
  description:
    "Live congestion at busy Ahmedabad junctions from real TomTom readings, with history and typical-week patterns.",
  keywords: ["traffic", "Ahmedabad", "congestion", "live traffic"],
  icons: { icon: FAVICON_SVG },
}

export const viewport: Viewport = {
  themeColor: "#eef1f4",
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body
        className={`${overpass.variable} flex min-h-screen flex-col bg-background font-sans text-foreground antialiased`}
      >
        <SiteHeader />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-16 pt-8 sm:px-6 lg:pt-12">{children}</main>
        <SiteFooter />
        <Analytics />
      </body>
    </html>
  )
}
