/**
 * layout.tsx: fonts, the light/dark theme, the toast stack, and the shared
 * header + footer around every page. Pages decide their own width (PageContainer or full-bleed).
 */

import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/toaster"
import "./globals.css"

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" })
// Geist Mono: every changing figure (percentages, times, counts), like a readout board.
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" })

const FAVICON_SVG =
  'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="8" y="1" width="16" height="30" rx="5" fill="%2317171a"/><circle cx="16" cy="8" r="3.5" fill="%23fb7185"/><circle cx="16" cy="16" r="3.5" fill="%23facc15"/><circle cx="16" cy="24" r="3.5" fill="%234ade80"/></svg>'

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
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning className={`${geist.variable} ${geistMono.variable}`}>
      <body className="flex min-h-dvh flex-col bg-background font-sans text-[15px] text-foreground antialiased">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
          <Toaster />
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  )
}
