import { networkInterfaces } from "node:os"

// This PC's own addresses, so `npm run dev` also works from a phone on the same Wi-Fi.
const ownAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((address) => address.family === "IPv4" && !address.internal)
  .map((address) => address.address)

const internalApiUrl = process.env.API_INTERNAL_URL || (process.env.NODE_ENV === "development" ? "http://localhost:8000" : "")

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ownAddresses,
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
