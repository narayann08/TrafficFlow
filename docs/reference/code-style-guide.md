# Code Style Guide: write code you can explain

The goal is that **any team member can open any backend or ML file and explain it in a viva**. Choose clarity over cleverness every time.

## 1. The ten rules

1. **Every file starts with a docstring** that says *what* the file does and *why* it exists (template below).
2. **One function = one job.** If a function needs "and" to describe it, split it. Aim for **≤ 30 lines** per function and **≤ 200 lines** per file.
3. **Names say what things are, with units:** `free_flow_speed_kmph`, `slot_time`, `rain_mm`. Not `ffs`, `t`, `r`.
4. **Type hints on every function** (Python) and **no `any`** (TypeScript).
5. **Sync code only** in the backend: plain `def` endpoints and `pymongo`. No `async`/`await`, which removes a whole class of confusion. FastAPI runs sync endpoints in a thread pool, which is fast enough for us.
6. **Functions over classes.** Use a class only when it holds state that belongs together (e.g. `BaselineModel`). Data is passed as `dict`s or Pydantic models.
7. **No magic numbers.** Thresholds, intervals and limits go in `config.py`, `levels.py` or as `UPPER_CASE` constants at the top of a file.
8. **Comments explain *why*, not *what*.** The code already says what.
9. **Fail loudly and clearly.** Raise or log errors with a message a human can act on. Never `except: pass`.
10. **Layers don't skip:** routers → services → db / external APIs. Routers hold no business logic (see [architecture.md §3](architecture.md#3-folder-layout-target-after-phase-8)).

## 2. File docstring template (Python)

```python
"""
collector.py: runs ONE data collection: asks TomTom about every active hotspot,
asks Open-Meteo about the weather, and saves everything to MongoDB.

Who calls this:  scripts/collect_once.py (GitHub Actions, every 30 min)
                 routers/admin.py (POST /api/admin/collect, fallback)
Why it exists:   the ML models need a long, clean history of real readings.
"""
```

## 3. Function docstrings

One or two plain sentences. Add an example if it helps.

```python
def round_down_to_slot(moment: datetime, interval_min: int) -> datetime:
    """Round a time down to the start of its collection slot.

    Example: 10:43 with a 30-minute interval -> 10:30.
    """
```

## 4. Good vs bad: Python

❌ Hard to explain:

```python
def proc(d):
    return [dict(x, l=("low" if x["cs"]/x["ff"]>=.8 else "normal" if x["cs"]/x["ff"]>=.6 else "high" if x["cs"]/x["ff"]>=.4 else "heavy")) for x in d if x.get("ff")]
```

✅ Easy to explain:

```python
LEVEL_THRESHOLDS = [   # (minimum ratio, level): checked from top to bottom
    (0.80, "low"),
    (0.60, "normal"),
    (0.40, "high"),
]


def congestion_ratio(current_speed_kmph: float, free_flow_speed_kmph: float) -> float:
    """How fast traffic moves compared with an empty road (1.0 = empty road)."""
    if free_flow_speed_kmph <= 0:
        raise ValueError("free_flow_speed_kmph must be positive")
    ratio = current_speed_kmph / free_flow_speed_kmph
    return round(min(max(ratio, 0.0), 1.0), 3)


def ratio_to_level(ratio: float, road_closure: bool = False) -> str:
    """Turn a congestion ratio into one of: low, normal, high, heavy."""
    if road_closure:
        return "heavy"
    for minimum_ratio, level in LEVEL_THRESHOLDS:
        if ratio >= minimum_ratio:
            return level
    return "heavy"
```

## 5. Good vs bad: TypeScript / React

❌ One giant component that fetches, transforms, retries and renders, with `any` everywhere (v1's `traffic-dashboard.tsx`).

✅ Small pieces:

```tsx
// components/traffic/level-badge.tsx
import { LEVELS, type Level } from "@/lib/levels"

/** Coloured badge that always shows the level as text too (not colour alone). */
export function LevelBadge({ level }: { level: Level }) {
  const { label, color } = LEVELS[level]
  return (
    <span className="rounded px-2 py-0.5 text-xs font-semibold" style={{ backgroundColor: color + "22", color }}>
      {label.toUpperCase()}
    </span>
  )
}
```

```tsx
// app/page.tsx (the Live page) only arranges components
export default function LivePage() {
  const { data, error, isLoading } = useLive()
  if (isLoading) return <LoadingCard />
  if (error) return <ErrorCard error={error} />
  return (
    <>
      <CitySummary city={data.city} weather={data.weather} />
      <TrafficMap hotspots={data.hotspots} />
      <HotspotList hotspots={data.hotspots} />
    </>
  )
}
```

## 6. Logging

- Use Python's `logging` module, never `print` (except in `scripts/` for human-readable tables).
- Create one logger per file: `logger = logging.getLogger(__name__)`.
- Messages say what happened and include the important values:

```python
logger.info("Collected %d/%d hotspots for slot %s", ok_count, total, slot_time.isoformat())
logger.warning("TomTom failed for %s: %s", hotspot_id, error_message)
```

- **Never log API keys, full TomTom URLs, or the MongoDB URI.** See [config-and-security.md §4](config-and-security.md#4-secrets-never-leak-checklist).

## 7. Errors in the API

- Raise `ApiError(status, code, message)` from `app/errors.py`. A single exception handler turns it into `{"error": {"code", "message"}}` ([api.md](api.md#errors)).
- Unexpected exceptions are caught by a global handler. It logs the details and returns `500 INTERNAL_ERROR` with a generic message.

## 8. Formatting and tools

| Tool | Where | Command |
|---|---|---|
| `ruff` (lint + format) | backend | `ruff check .` and `ruff format .` |
| `pytest` | backend | `pytest` |
| ESLint | frontend | `npm run lint` |
| TypeScript | frontend | `npx tsc --noEmit` |

## 9. Git habits

- Small commits with clear messages: `collector: retry TomTom on 429 and 5xx`.
- One phase = one branch (e.g. `phase-2-collector`), merged when its Definition of Done is met.
- Never commit `.env`, model files, or any exported data.

## 10. "Explain it" test

Before merging, pick any function you wrote and explain it **out loud in 3 sentences** to a teammate. If you can't, simplify it. Every phase doc ends with an "Explain it in 3 sentences" section for this reason.
