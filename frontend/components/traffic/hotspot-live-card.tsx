/**
 * hotspot-live-card.tsx: the "right now" panel on the junction page: speed gauge,
 * level, delay and freshness of the newest reading (GET /api/hotspots/{id}).
 */

import { EmptyCard } from "@/components/states/empty-card"
import { LevelBadge } from "@/components/traffic/level-badge"
import { SpeedGauge } from "@/components/traffic/speed-gauge"
import { UpdatedAgo } from "@/components/traffic/updated-ago"
import { formatDelay, formatSpeed } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LatestReading } from "@/lib/types"

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] bg-muted px-3 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="readout mt-0.5 text-lg">{value}</dd>
    </div>
  )
}

export function HotspotLiveCard({ latest }: { latest: LatestReading | null }) {
  if (!latest) {
    return (
      <EmptyCard
        title="No readings for this junction yet"
        message="New readings arrive every 30 minutes. This panel fills in after the next one."
      />
    )
  }

  const { color, description } = LEVELS[latest.level]
  return (
    <section className="panel space-y-5 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Right now</h2>
        <LevelBadge level={latest.level} />
      </div>
      <SpeedGauge speedKmph={latest.current_speed_kmph} ratio={latest.congestion_ratio} level={latest.level} />
      <p className="text-center text-sm text-muted-foreground">
        <span className="font-medium" style={{ color }}>
          {description}
        </span>
        . Free-flow speed here is {formatSpeed(latest.free_flow_speed_kmph)}.
      </p>
      <dl className="grid grid-cols-2 gap-2">
        <Stat label="Extra time on this road" value={formatDelay(latest.delay_min)} />
        <Stat label="Reading for" value={`${latest.local_time} IST`} />
      </dl>
      {latest.road_closure && <p className="text-sm font-semibold text-destructive">This road is reported closed.</p>}
      <p className="text-center text-xs">
        <UpdatedAgo isoUtc={latest.slot_time} isStale={latest.is_stale} />
      </p>
    </section>
  )
}
