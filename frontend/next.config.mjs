import { networkInterfaces } from "node:os"

// This PC's own addresses, so `npm run dev` also works from a phone on the same Wi-Fi.
const ownAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((address) => address.family === "IPv4" && !address.internal)
  .map((address) => address.address)

const internalApiUrl = process.env.API_INTERNAL_URL || (process.env.NODE_ENV === "development" ? "http://localhost:8000" : "")

const isDev = process.env.NODE_ENV === "development"
const apiOrigin = process.env.NEXT_PUBLIC_API_URL ? new URL(process.env.NEXT_PUBLIC_API_URL).origin : ""

// What a page may load and from where. Only the map comes from other sites:
// OpenStreetMap's pictures, and TomTom's roads, which traffic-roads.tsx fetches as data.
const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js starts each page with small inline scripts. The dev server also needs eval,
  // and Vercel's visit counter has its own address there.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval' https://va.vercel-scripts.com" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "font-src 'self'",
  `connect-src 'self' https://api.tomtom.com${apiOrigin ? ` ${apiOrigin}` : ""}${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ")

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // OpenStreetMap asks to see which site its map tiles are shown on, so not "no-referrer"
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ownAddresses,
  poweredByHeader: false,
  agentRules: false, // or `next dev` writes its own AGENTS.md into the project
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
  // About became part of How it works: old links still land there, at the same anchors.
  async redirects() {
    return [{ source: "/about", destination: "/model", permanent: false }]
  },
  // In local dev (without NEXT_PUBLIC_API_URL), proxy /api/* to localhost:8000 so a phone
  // on the same Wi-Fi can reach the API without needing to know the PC's API port.
  async rewrites() {
    if (!internalApiUrl) return []
    return [{ source: "/api/:path*", destination: `${internalApiUrl.replace(/\/$/, "")}/api/:path*` }]
  },
}
export default nextConfig
