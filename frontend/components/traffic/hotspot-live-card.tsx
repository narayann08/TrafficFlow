"use client"

/**
 * hotspot-live-card.tsx: the "right now" panel on the junction page. The level and
 * the figure stand on the sign at the top of the page (junction-scene.tsx), so this
 * panel leads with how now compares with the usual for this weekday and hour (from
 * the typical-week pattern), then a scale from jammed to free flow marking both,
 * what that means for a short drive, and how the reading is made.
 */

import { Radio, TriangleAlert } from "lucide-react"
import { EmptyCard } from "@/components/states/empty-card"
import { Skeleton } from "@/components/ui/skeleton"
import { usePattern } from "@/hooks/use-api"
import { clock, formatPercent, tripMinutes } from "@/lib/format"
import { LEVEL_ORDER, LEVELS, levelMaxRatio } from "@/lib/levels"
import type { LatestReading, PatternCell } from "@/lib/types"
import { compareWithUsual, istSlot, slotLabel, usualCell, weekdayName } from "@/lib/usual"
import { cn } from "@/lib/utils"

const JAMMED_TO_FREE = [...LEVEL_ORDER].reverse()

const MARKER = {
  now: "z-10 bg-foreground ring-2 ring-card",
  usual: "z-0 border-2 border-foreground bg-card",
}

const TONE = {
  slower: "text-[var(--level-high)]",
  freer: "text-[var(--level-low)]",
  usual: "text-foreground",
}

/** A dot on the scale: Now solid, Usual hollow. Inset by half its width so 0% and 100% never overhang the track. */
function Marker({ ratio, kind }: { ratio: number; kind: keyof typeof MARKER }) {
  const clamped = Math.min(1, Math.max(0, ratio))
  return (
    <span
      className={cn("absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full", MARKER[kind])}
      style={{ left: `calc(8px + (100% - 16px) * ${clamped})` }}
      aria-hidden
    />
  )
}

function KeyItem({ ratio, kind, label }: { ratio: number; kind: keyof typeof MARKER; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={cn("size-3 rounded-full", MARKER[kind])} aria-hidden />
      {label} <span className="readout font-semibold text-foreground">{formatPercent(ratio)}</span>
    </span>
  )
}

/** The scale from jammed to free flow, the current level's band in full colour. */
function Scale({ latest, cell }: { latest: LatestReading; cell?: PatternCell }) {
  return (
    <div className="space-y-2">
      <div
        className="relative h-6"
        role="img"
        aria-label={cell ? `Now ${formatPercent(latest.congestion_ratio)}, usual ${formatPercent(cell.average_ratio)}` : `Now ${formatPercent(latest.congestion_ratio)}`}
      >
        <div className="absolute inset-x-0 top-1/2 flex h-2.5 -translate-y-1/2 gap-[3px]">
          {JAMMED_TO_FREE.map((level) => (
            <span
              key={level}
              className="h-full rounded-full"
              style={{
                flexGrow: levelMaxRatio(level) - LEVELS[level].minRatio,
                flexBasis: 0,
                // the other levels stay their own colour, only softened, so the scale still reads
                backgroundColor: level === latest.level ? LEVELS[level].fill : `color-mix(in srgb, ${LEVELS[level].fill} 55%, var(--muted))`,
              }}
            />
          ))}
        </div>
        {cell && <Marker ratio={cell.average_ratio} kind="usual" />}
        <Marker ratio={latest.congestion_ratio} kind="now" />
      </div>
      <div className="flex justify-between text-[12px] text-muted-foreground" aria-hidden>
        <span>Jammed</span>
        <span>Free flow</span>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-[13px] text-soft" aria-hidden>
        <KeyItem ratio={latest.congestion_ratio} kind="now" label="Now" />
        {cell && <KeyItem ratio={cell.average_ratio} kind="usual" label="Usual" />}
      </div>
    </div>
  )
}

/** Now against the usual: the answer in one line, the usual it comes from under it, then the scale. */
function NowVsUsual({ id, latest }: { id: string; latest: LatestReading }) {
  const { data, error } = usePattern(id)
  const cell = data ? usualCell(data.cells, new Date(latest.slot_time)) : undefined
  const comparison = cell ? compareWithUsual(latest.congestion_ratio, cell.average_ratio) : null

  return (
    <>
      <div className="min-h-[60px]">
        {error && !data ? (
          <p className="text-sm text-muted-foreground">The usual for this hour couldn&apos;t load right now.</p>
        ) : !data ? (
          <div className="space-y-2.5 pt-1">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ) : comparison && cell ? (
          <>
            <p className={cn("text-[22px] leading-7 font-semibold tracking-[-0.01em]", TONE[comparison.tone])}>{comparison.text}</p>
            <p className="mt-1.5 text-sm text-soft">
              Usually <span className="readout">{formatPercent(cell.average_ratio)}</span> on {slotLabel(cell)}, from {cell.samples}{" "}
              {cell.samples === 1 ? "reading" : "readings"}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">No usual for this hour yet. It appears once an earlier {weekdayName(istSlot(new Date(latest.slot_time)).day)} has readings at this time.</p>
        )}
      </div>
      <div className="mt-6">
        <Scale latest={latest} cell={cell} />
      </div>
    </>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-4 first:pl-0 last:pr-0">
      <dt className="text-[12px] text-muted-foreground">{label}</dt>
      <dd className="readout mt-1 text-[17px] font-semibold">{value}</dd>
    </div>
  )
}

export function HotspotLiveCard({ id, latest }: { id: string; latest: LatestReading | null }) {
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
        <h2 className="font-semibold">{latest.is_stale ? "Newest reading" : "Right now"}</h2>
        {latest.is_stale && <p className="text-[13px] font-medium text-warning">Delayed, {clock(latest.local_time)} reading</p>}
      </div>
      <div className="mt-5">
        <NowVsUsual id={id} latest={latest} />
      </div>
      <dl className="mt-6 grid grid-cols-2 divide-x divide-border border-t border-border pt-5">
        <Fact label="10 min on empty roads takes" value={`${tripMinutes(latest.congestion_ratio)}\u00a0min`} />
        <Fact label="Its slowest roads" value={formatPercent(latest.slowest_ratio)} />
      </dl>
      {latest.road_closure && (
        <p className="mt-4 flex items-center gap-2 rounded-[8px] bg-[color-mix(in_srgb,var(--destructive)_10%,transparent)] px-3 py-2 text-sm font-medium text-destructive">
          <TriangleAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
          Part of a road here is reported closed
        </p>
      )}
      <p className="mt-auto pt-4 text-[12px] leading-5 text-muted-foreground">
        Measured by travel time on the main roads within 250&nbsp;m. Its slowest roads are the worst quarter of them, so one jammed
        approach doesn&apos;t hide in the average.
      </p>
    </section>
  )
}
