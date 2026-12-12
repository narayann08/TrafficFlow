/**
 * hotspot-live-card.tsx: "NOW" card on the junction page: level, speed, delay
 * and freshness of the newest reading (GET /api/hotspots/{id}).
 */

import { EmptyCard } from "@/components/states/empty-card"
import { LevelBadge } from "@/components/traffic/level-badge"
import { UpdatedAgo } from "@/components/traffic/updated-ago"
import { formatDelay, formatNumber, formatPercent, formatSpeed } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LatestReading } from "@/lib/types"

export function HotspotLiveCard({ latest }: { latest: LatestReading | null }) {
  if (!latest) {
    return (
      <EmptyCard
        title="No readings for this junction yet"
        message="The collector runs every 30 minutes. Check back soon."
      />
    )
  }

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Now</span>
        <LevelBadge level={latest.level} />
        <span className="text-sm text-muted-foreground">({LEVELS[latest.level].description})</span>
      </div>
      <p>
        <span className="font-display text-5xl">{formatNumber(latest.current_speed_kmph)}</span>{" "}
        <span className="text-muted-foreground">km/h (normal {formatSpeed(latest.free_flow_speed_kmph)})</span>
      </p>
      <ul className="space-y-1 text-sm">
        <li>{formatPercent(latest.congestion_ratio)} of free-flow speed</li>
        <li>{formatDelay(latest.delay_min)} on this road segment</li>
        {latest.road_closure && <li className="font-semibold text-red-400">Road reported closed</li>}
        <li>
          Reading for {latest.local_time} IST · <UpdatedAgo isoUtc={latest.slot_time} isStale={latest.is_stale} />
        </li>
      </ul>
    </section>
  )
}
