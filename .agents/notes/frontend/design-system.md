---
name: Frontend Design System
description: Visual tokens, typography, View Transitions, client cache, and loading conventions for health.sharath.page.
---

# Design System — Health (`health.sharath.page`)

See [DESIGN.md](../../../DESIGN.md) and [PRODUCT.md](../../../PRODUCT.md) for the authoritative Impeccable design and product records.

- **Visual World:** Daylight Swiss Athletic Timing (`#f5f4ef` warm chalk ground, `#ffffff` work sheets, `#12222b` committed slate-navy rail, `#e54d2e` vermilion active detent).
- **Typography:** `Plus Jakarta Sans` (headings lead directly — never add kickers or eyebrows above headings) + `JetBrains Mono` strictly for tabular telemetry, timestamps, and MCP CLI output.
- **Brand Mark:** Open 270° dial arc (`#f5f4ef`) + vermilion vital detent (`#e54d2e`) on `#12222b` (`BrandMark.tsx`, `public/favicon.svg`, `public/logo.png`).
- **Motion & Loading:** Hash routing (`src/client/lib/router.ts`), directional `document.startViewTransition` (`src/client/lib/transitions.ts`), read-through prefetch cache (`src/client/lib/cache.ts`), and layout-matched warm-stone `.skel` shimmer skeletons (`src/client/components/Skeletons.tsx`).
- **Charts:** Zero third-party charting libraries; bespoke responsive daylight SVG components (`DayTimeline.tsx`, `SleepHypnogram.tsx`, `TrendChart.tsx`, `Sparkline.tsx`, `Strip.tsx`).
