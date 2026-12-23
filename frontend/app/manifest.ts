/**
 * manifest.ts: lets commuters pin TrafficFlow to their phone's home screen.
 * No cached traffic data is served offline: live readings always come from the API.
 */

import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TrafficFlow: live traffic and forecasts for Ahmedabad",
    short_name: "TrafficFlow",
    description:
      "Live congestion at 40 Ahmedabad junctions, typical-week patterns, and 7-day forecasts to help pick when to leave.",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f7f8",
    theme_color: "#1f4ac9",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  }
}
