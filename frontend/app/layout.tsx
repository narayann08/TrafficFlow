/**
 * layout.tsx: fonts, the light/dark theme, and the shared
 * header + footer around every page. Pages decide their own width (PageContainer or full-bleed).
 */

import type { Metadata, Viewport } from "next"
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { ThemeProvider } from "@/components/theme-provider"
import "./globals.css"

const instrument = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument" })
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage" })

const FAVICON_SVG =
  'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="7" y="1" width="18" height="30" rx="6" fill="%231c1b19"/><circle cx="16" cy="7.5" r="3.6" fill="%23fb7185"/><circle cx="16" cy="16" r="3.6" fill="%23facc15"/><circle cx="16" cy="24.5" r="3.6" fill="%234ade80"/></svg>'

export const metadata: Metadata = {
  title: "TrafficFlow | Live traffic in Ahmedabad",
  description:
    "Live congestion at busy Ahmedabad junctions from real TomTom readings, with history and typical-week patterns.",
  keywords: ["traffic", "Ahmedabad", "congestion", "live traffic"],
  icons: { icon: FAVICON_SVG },
}

export const viewport: Viewport = {
  themeColor: "#f6f8fc", // the default (light) theme
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${instrument.variable} ${bricolage.variable}`}>
      <body className="flex min-h-dvh flex-col bg-background font-sans text-foreground antialiased">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  )
}
