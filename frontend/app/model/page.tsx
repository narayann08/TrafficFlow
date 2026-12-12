/**
 * model/page.tsx: placeholder until Phase 6 adds "How it works" (models and accuracy).
 */

import { ComingSoonCard } from "@/components/states/coming-soon-card"

export default function ModelPage() {
  return (
    <ComingSoonCard
      title="How it works"
      message="TrafficFlow collects readings, learns each junction's rhythm, forecasts the day ahead, then checks itself against what really happened. This page explains each step and shows the measured accuracy once the first model is trained."
    />
  )
}
