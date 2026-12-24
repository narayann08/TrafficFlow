/**
 * sitemap.ts: main pages of TrafficFlow for search engines.
 */

import type { MetadataRoute } from "next"

// Vercel sets its own production address at build time; NEXT_PUBLIC_SITE_URL overrides it (own domain).
const VERCEL_HOST = process.env.VERCEL_PROJECT_PRODUCTION_URL
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || (VERCEL_HOST ? `https://${VERCEL_HOST}` : "http://localhost:3000")).replace(/\/$/, "")

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "hourly", priority: 1.0 },
    { url: `${SITE_URL}/plan`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/model`, changeFrequency: "daily", priority: 0.7 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
  ]
}
