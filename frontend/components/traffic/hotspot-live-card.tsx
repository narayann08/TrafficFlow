"use client"

/**
 * hotspot-live-card.tsx: the "right now" panel on the junction page. The reading
 * as a large figure with its level, then a scale from jammed to free flow that
 * marks where now and the usual for this weekday and hour fall (the usual comes
 * from the typical-week pattern), and the freshness of the newest reading.
 */

import { Radio } from "lucide-react"
import { EmptyCard } from "@/components/states/empty-card"
import { LevelTag } from "@/components/ui/lamp"
import { Skeleton } from "@/components/ui/skeleton"
import { usePattern } from "@/hooks/use-api"
import { useCountUp } from "@/hooks/use-count-up"
import { clock, formatPercent, tripMinutes } from "@/lib/format"
import { LEVEL_ORDER, LEVELS, levelMaxRatio } from "@/lib/levels"
import type { LatestReading } from "@/lib/types"
import { compareWithUsual, slotLabel, usualCell } from "@/lib/usual"
import { cn } from "@/lib/utils"

const JAMMED_TO_FREE = [...LEVEL_ORDER].reverse()

/** A dot sitting on the scale; Now is solid with its label above, Usual hollow with its label below. */
function Marker({ ratio, label, hollow }: { ratio: number; label: string; hollow?: boolean }) {
  const position = Math.min(1, Math.max(0, ratio)) * 100
  return (
    <span
      className={cn(
        "absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full",
        hollow ? "z-0 border-2 border-foreground bg-card" : "z-10 bg-foreground ring-2 ring-card",
      )}
      style={{ left: `${position}%` }}
      aria-hidden
    >
      <span
        className={cn(
          "readout absolute text-[11px] whitespace-nowrap",
          // near the ends the label leans inwards so it stays inside the card
          position > 85 ? "right-0" : position < 15 ? "left-0" : "left-1/2 -translate-x-1/2",
          hollow ? "top-full mt-1.5 text-muted-foreground" : "bottom-full mb-1.5 text-foreground",
        )}
      >
        {label} {formatPercent(ratio)}
      </span>
    </span>
  )
}

function NowVsUsual({ id, latest }: { id: string; latest: LatestReading }) {
  const { data } = usePattern(id)
  const cell = data ? usualCell(data.cells, new Date(latest.slot_time)) : undefined
  const comparison = cell ? compareWithUsual(latest.congestion_ratio, cell.average_ratio) : null

  return (
    <div className="space-y-4">
      <div className="relative h-[60px]" role="img" aria-label={cell ? `Now ${formatPercent(latest.congestion_ratio)}, usual ${formatPercent(cell.average_ratio)}` : `Now ${formatPercent(latest.congestion_ratio)}`}>
        <div className="absolute inset-x-0 top-1/2 flex h-1.5 -translate-y-1/2 gap-[3px]">
          {JAMMED_TO_FREE.map((level) => (
            <span
              key={level}
              className="h-full rounded-full"
              style={{ flexGrow: levelMaxRatio(level) - LEVELS[level].minRatio, flexBasis: 0, backgroundColor: LEVELS[level].fill, opacity: level === latest.level ? 1 : 0.3 }}
            />
          ))}
        </div>
        <Marker ratio={latest.congestion_ratio} label="Now" />
        {cell && <Marker ratio={cell.average_ratio} label="Usual" hollow />}
      </div>
      <div className="readout flex justify-between text-[11px] text-muted-foreground" aria-hidden>
        <span>Jammed</span>
        <span>Free flow</span>
      </div>
      {!data ? (
        <Skeleton className="h-4 w-2/3" />
      ) : comparison && cell ? (
        <p className="text-sm text-soft">
          <span
            className={cn(
              "font-medium",
              comparison.tone === "slower" ? "text-[var(--level-high)]" : comparison.tone === "freer" ? "text-[var(--level-low)]" : "text-foreground",
            )}
          >
            {comparison.text}
          </span>
          . Usually <span className="readout">{formatPercent(cell.average_ratio)}</span> on {slotLabel(cell)}, from {cell.samples}{" "}
          {cell.samples === 1 ? "reading" : "readings"}.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">No usual for this hour yet: it appears once this weekday and hour have readings.</p>
      )}
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-4 first:pl-0">
      <dt className="text-[12px] text-muted-foreground">{label}</dt>
      <dd className="readout mt-1 text-[17px] font-semibold">{value}</dd>
    </div>
  )
}

export function HotspotLiveCard({ id, latest }: { id: string; latest: LatestReading | null }) {
  const shown = useCountUp((latest?.congestion_ratio ?? 0) * 1000) / 1000
  if (!latest) {
    return (
      <EmptyCard
        icon={Radio}
        title="No readings for this junction yet"
        message="New readings arrive every 30 minutes. This panel fills in after the next one."
      />
    )
  }

  return (
    <section className="panel flex flex-col p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Right now</h2>
        <p className={latest.is_stale ? "text-[13px] font-medium text-warning" : "text-[13px] text-muted-foreground"}>
          {latest.is_stale ? "Delayed, " : ""}
          {clock(latest.local_time)} reading
        </p>
      </div>
      <div className="mt-6 flex items-end justify-between gap-4">
        <div>
          <p className="figure text-[64px]">{formatPercent(shown)}</p>
          <p className="mt-2 text-[13px] text-muted-foreground">of free-flow speed</p>
        </div>
        <LevelTag level={latest.level} className="mb-6 text-sm" />
      </div>
      <div className="mt-6">
        <NowVsUsual id={id} latest={latest} />
      </div>
      <dl className="mt-6 grid grid-cols-2 divide-x divide-border border-t border-border pt-5">
        <Fact label="10 min on empty roads now takes" value={`${tripMinutes(latest.congestion_ratio)} min`} />
        <Fact label="Its slowest roads" value={formatPercent(latest.slowest_ratio)} />
      </dl>
      {latest.road_closure && <p className="mt-4 text-sm font-medium text-destructive">Part of a road here is reported closed</p>}
      <p className="mt-4 text-[12px] leading-5 text-muted-foreground text-pretty">
        Measured by travel time on the main roads within 250&nbsp;m. Its slowest roads are the worst quarter of them, so
        one jammed approach doesn&apos;t hide in the average.
      </p>
    </section>
  )
}
