---
name: Frontend Design System
description: Visual tokens, typography, View Transitions, client cache, and loading conventions for health.sharath.page.
---

# Design System — Health (`health.sharath.page`)

A calm, warm-black personal biometric instrument inspired by Swiss editorial typography and physical lab instruments. Avoid generic dark-SaaS neon glows, noisy card grids, or heavy charting libraries.

## Tokens (`src/client/index.css`)

- **Surfaces:** `--color-ink-0` (`#0b0b0a` canvas), `--color-ink-1` (`#121211` panels), `--color-ink-2` (`#191917` elevated/active), `--color-ink-3` (`#22221f` hover/controls).
- **Hairlines:** `--color-line` (`rgb(236 232 223 / 0.075)`), `--color-line-strong` (`0.14`).
- **Ink:** `--color-paper` (`#ece8df`), `--color-muted` (`#a29d92`), `--color-faint` (`#6b675e`).
- **Signal:** `--color-signal` (`#d7f36b` chartreuse) with `--color-signal-ink` (`#141a05`) — reserved strictly for active indicator, primary CTA, and "now"/scrub focus markers.
- **Typography:** `Instrument Serif` (editorial display headings & brand wordmark), `Geist` (UI copy), `Geist Mono` (`eyebrow` telemetry labels, timestamps, CLI output, tabular numerals via `.tabular`).
- **CVD-Separated Data Hues:**
  - Heart Rate `#e0634f`, Steps `#8a9f36`, Sleep `#8b7fe8`, HRV `#4f8fd8`, SpO2 `#2fa596`, Energy `#c98a34`, Zones `#d0703a`, Resp `#3aa3c0`, Skin Temp `#c26a8a`.
  - Sleep stages (ordered set): Awake `#c98a34`, REM `#2fa596`, Light `#8b7fe8`, Deep `#4552c9`.

## Routing, Transitions & Loading

- **Hash routing (`src/client/lib/router.ts`):** Uses `#/day/YYYY-MM-DD`, `#/trends`, `#/workouts`, `#/mcp`, `#/sources` so SPA URLs never collide with Worker-first paths (`/mcp`, `/sources/*`, `/auth/*`, `/api/*`).
- **View Transitions (`src/client/lib/transitions.ts`):** Wrap route/day changes in `withViewTransition(update, { kind, dir })`. Sets `data-vt="page" | "day"` and `data-vt-dir="forward" | "back" | "none"` on `<html>`, automatically respects `prefers-reduced-motion`, and shares `view-transition-name: nav-indicator` across nav tabs.
- **Read-through cache (`src/client/lib/cache.ts`):** Prefetches/caches days, trends, and workouts (`within(promise, ms)`) so View Transitions morph real content instead of flashing skeletons. Call `invalidateAll()` after sync or data wipe.
- **Loading states (`src/client/components/Skeletons.tsx`):** Always use layout-matched `.skel` shimmer skeletons on initial load; keep stale data visible with an inline refresh indicator during date/range switches.
- **Charts:** Zero third-party chart dependencies (`recharts` removed). Keep bespoke responsive SVG components (`DayTimeline.tsx`, `SleepHypnogram.tsx`, `TrendChart.tsx`, `Sparkline.tsx`, `Strip.tsx`).
