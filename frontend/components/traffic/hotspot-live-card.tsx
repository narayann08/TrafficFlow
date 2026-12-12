/**
 * hotspot-live-card.tsx: the "right now" panel on the junction page: level,
 * speed, delay and freshness of the newest reading (GET /api/hotspots/{id}).
 * It is the one solid indigo block on the page, because it answers the main question.
 */

import { EmptyCard } from "@/components/states/empty-card"
import { LevelBadge } from "@/components/traffic/level-badge"
import { SpeedBar } from "@/components/traffic/speed-bar"
import { UpdatedAgo } from "@/components/traffic/updated-ago"
import { formatDelay, formatNumber, formatPercent, formatSpeed } from "@/lib/format"
import { LEVELS } from "@/lib/levels"
import type { LatestReading } from "@/lib/types"

export function HotspotLiveCard({ latest }: { latest: LatestReading | null }) {
  if (!latest) {
    return (
      <EmptyCard
        title="No readings for this junction yet"
        message="New readings arrive every 30 minutes. This panel fills in after the next one."
      />
    )
  }

  return (
    <section className="space-y-5 rounded-xl bg-primary p-6 text-primary-foreground">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold">Right now</h2>
        <LevelBadge level={latest.level} />
      </div>
      <div>
        <p className="flex items-baseline gap-2">
          <span className="text-7xl font-extrabold leading-none tracking-[-0.04em]">
            {formatNumber(latest.current_speed_kmph)}
          </span>
          <span className="text-lg font-semibold text-white/70">km/h</span>
        </p>
        <p className="mt-2 text-white/70">
          {LEVELS[latest.level].description}. Free-flow speed here is {formatSpeed(latest.free_flow_speed_kmph)}.
        </p>
      </div>
      <SpeedBar ratio={latest.congestion_ratio} level={latest.level} onDark />
      <dl className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-white/60">Speed vs free flow</dt>
          <dd className="text-xl font-bold">{formatPercent(latest.congestion_ratio)}</dd>
        </div>
        <div>
          <dt className="text-white/60">Extra time on this road</dt>
          <dd className="text-xl font-bold">{formatDelay(latest.delay_min)}</dd>
        </div>
      </dl>
      {latest.road_closure && <p className="font-semibold text-[#f5c451]">This road is reported closed.</p>}
      <p className="border-t border-white/15 pt-4 text-sm text-white/70">
        Reading for {latest.local_time} IST, <UpdatedAgo isoUtc={latest.slot_time} isStale={latest.is_stale} onDark />
      </p>
    </section>
  )
}
