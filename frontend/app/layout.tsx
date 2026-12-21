/**
 * layout.tsx: fonts, the light/dark theme, the toast stack, and the shared
 * header + footer around every page. Pages decide their own width (PageContainer or full-bleed).
 */

import type { Metadata, Viewport } from "next"
import { Overpass } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/toaster"
import "./globals.css"

// Overpass: an open font drawn from Highway Gothic, the lettering of road signs.
// One family for everything; changing figures use its tabular digits.
const overpass = Overpass({ subsets: ["latin"], variable: "--font-overpass" })

const FAVICON_SVG =
  'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="8" y="1" width="16" height="30" rx="5" fill="%2317171a"/><circle cx="16" cy="8" r="3.5" fill="%23ef4444"/><circle cx="16" cy="16" r="3.5" fill="%23facc15"/><circle cx="16" cy="24" r="3.5" fill="%234ade80"/></svg>'

export const metadata: Metadata = {
  title: "TrafficFlow | Live traffic in Ahmedabad",
  description:
    "Live congestion at busy Ahmedabad junctions from real TomTom readings, with history and typical-week patterns.",
  keywords: ["traffic", "Ahmedabad", "congestion", "live traffic"],
  icons: { icon: FAVICON_SVG },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f8" },
    { media: "(prefers-color-scheme: dark)", color: "#111113" },
  ],
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning className={overpass.variable}>
      <body className="flex min-h-dvh flex-col bg-background font-sans text-[15px] text-foreground antialiased">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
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
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  )
}
