---
name: Frontend Design System
description: Visual tokens, typography, View Transitions, client cache, and loading conventions for health.sharath.page.
---

# Design System — Health (`health.sharath.page`)

See [DESIGN.md](../../../DESIGN.md) and [PRODUCT.md](../../../PRODUCT.md) for the authoritative Impeccable design and product records.

- **Visual World:** True Black Swiss Athletic Timing (`#000000` pure OLED black ground & sidebar rail, `#0b0b0d` carbon panels, `#1d1d22` hairlines, `#ffffff` ink, `#ff4d2d` vermilion active detent).
- **Typography:** `Plus Jakarta Sans` (headings lead directly — never add kickers or eyebrows above headings) + `JetBrains Mono` strictly for tabular telemetry, timestamps, and MCP CLI output.
- **Brand Mark:** Open 270° dial arc (`#ffffff`) + vermilion vital detent (`#ff4d2d`) on `#000000` with `#27272d` hairline (`BrandMark.tsx`, `public/favicon.svg`, `public/logo.png`).
- **Motion & Loading:** Hash routing (`src/client/lib/router.ts`), directional `document.startViewTransition` (`src/client/lib/transitions.ts`) with a 3px left-bar `nav-indicator` that never occludes labels, read-through prefetch cache (`src/client/lib/cache.ts`), and layout-matched dark `.skel` shimmer skeletons (`src/client/components/Skeletons.tsx`).
- **Charts:** Zero third-party charting libraries; bespoke responsive OLED-calibrated SVG components (`DayTimeline.tsx`, `SleepHypnogram.tsx`, `TrendChart.tsx`, `Sparkline.tsx`, `Strip.tsx`).
