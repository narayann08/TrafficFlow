/**
 * layout.tsx: fonts, the light/dark theme, the live status strip, and the shared
 * header + footer around every page. Pages decide their own width (PageContainer or full-bleed).
 */

import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono, Newsreader } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { StatusStrip } from "@/components/layout/status-strip"
import { ThemeProvider } from "@/components/theme-provider"
import "./globals.css"

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" })
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" })
const newsreader = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-newsreader" })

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
  themeColor: "#0f0f0e", // the default (dark) theme
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geist.variable} ${geistMono.variable} ${newsreader.variable}`}>
      <body className="flex min-h-dvh flex-col bg-background font-sans text-foreground antialiased">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
          <div className="signal-stripe" aria-hidden />
          <StatusStrip />
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  )
}
