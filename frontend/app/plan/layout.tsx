import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Plan when to leave",
  description:
    "Pick up to three Ahmedabad junctions on your route and compare half-hour forecasts to find the clearest time to leave.",
}

export default function PlanLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children
}
