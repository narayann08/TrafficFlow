import type { Metadata } from "next"

const ACRONYMS: Record<string, string> = {
  iskcon: "ISKCON",
  ctm: "CTM",
  rto: "RTO",
  cims: "CIMS",
}

/** Junctions whose id is shorter than their name. */
const NAMES: Record<string, string> = {
  "kalupur-station": "Kalupur Railway Station",
  "odhav-ring-road": "Odhav Ring Road Circle",
}

function humanizeSlug(id: string): string {
  return id
    .split("-")
    .filter(Boolean)
    .map((part) => ACRONYMS[part.toLowerCase()] ?? part[0].toUpperCase() + part.slice(1))
    .join(" ")
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const name = NAMES[id] ?? humanizeSlug(id)
  return {
    title: name,
    description: `Live traffic congestion, 24-hour and 7-day history, forecast, and typical-week heatmap for ${name} in Ahmedabad.`,
  }
}

export default function HotspotLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children
}
