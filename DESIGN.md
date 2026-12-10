# Design System — Health

<!-- impeccable:design-schema 1 -->
<!-- seed:2aef8bc20ff181df · mode: operate · True Black Swiss Athletic Timing -->

## Visual World

**True Black Swiss Athletic Timing** — inspired by precision Olympic split-timing instruments and OLED darkroom telemetry. Pure `#000000` black ground, stepped carbon work surfaces (`#0B0B0D` / `#141417`), razor-thin `#1D1D22` hairlines, pure `#FFFFFF` ink, and a single `#FF4D2D` vermilion active detent.

## Palette & Surfaces

- **Ground:** Pure OLED black `#000000` (`--color-ink-0`, `--color-rail`)
- **Work surfaces:** Stepped carbon `#0B0B0D` (`--color-ink-1`), elevated control surface `#141417` (`--color-ink-2`), active tab `#1E1E23` (`--color-ink-3`)
- **Hairlines:** `#1D1D22` (`--color-line`) and `#2E2E36` (`--color-line-strong`)
- **Ink:** Pure white `#FFFFFF` (`--color-paper`), muted `#9A9AA4` (`--color-muted`), faint `#6C6C76` (`--color-faint`)
- **Primary action / accent:** Crisp white `#FFFFFF` primary CTA (black ink `#000000`) and signal vermilion `#FF4D2D` (`--color-signal`) for the active nav bar detent & live indicators
- **Data series (high-contrast OLED calibrated):**
  - Heart Rate / Effort: `#FF4D3D` (`--color-hr`)
  - Steps / Movement / Positive: `#22C55E` (`--color-steps`)
  - Sleep: `#3B82F6` (`--color-sleep`) — stages: Deep `#2563EB`, Light `#60A5FA`, REM `#14B8A6`, Awake `#F59E0B`
  - HRV: `#14B8A6` (`--color-hrv`)
  - SpO2: `#38BDF8` (`--color-spo2`)
  - Energy / Calories: `#F59E0B` (`--color-energy`)
  - Zones: `#FB923C` (`--color-zones`)
  - Respiratory: `#22D3EE` (`--color-resp`)
  - Skin Temp: `#F472B6` (`--color-temp`)

## Typography

- **Display & UI:** `Plus Jakarta Sans` (400–700). Headings lead directly with crisp size/weight steps (`-0.025em` tracking) — **no eyebrows or kickers above headings**.
- **Numeric & CLI:** `JetBrains Mono` reserved strictly for tabular telemetry values, clock timestamps, dates, and the MCP CLI playground (`tabular-nums`).

## Motion & Navigation

- **Active Indicator:** 3px left vertical vermilion bar (`view-transition-name: nav-indicator`) so tab transitions glide smoothly without ever overlapping label text or icons.
- **View Transitions & Loading:** Directional `document.startViewTransition` across tabs and day stepping, read-through prefetch cache (`src/client/lib/cache.ts`), and dark `.skel` layout-matched skeletons (`src/client/components/Skeletons.tsx`).

## Brand Mark

**Open Dial + Vermilion Detent** (`BrandMark.tsx`, `public/favicon.svg`, `public/logo.png`) — a 270° open geometric white arc (`#FFFFFF`) with a single vermilion vital dot (`#FF4D2D`) at the upper-right opening inside a `#000000` squircle framed by a `#27272D` hairline. Zero EKG zigzags, zero medical crosses, zero letters.
