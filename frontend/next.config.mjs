import { networkInterfaces } from "node:os"

// This PC's own addresses, so `npm run dev` also works from a phone on the same Wi-Fi.
const ownAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((address) => address.family === "IPv4" && !address.internal)
  .map((address) => address.address)

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  allowedDevOrigins: ownAddresses,
  // Without NEXT_PUBLIC_API_URL the browser asks this site, which passes it on to the
  // local API. A phone can't reach "localhost:8000" itself.
  // About became part of How it works: old links still land there, at the same anchors.
  async redirects() {
    return [{ source: "/about", destination: "/model", permanent: false }]
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: "http://localhost:8000/api/:path*" }]
  },
}
export default nextConfig
