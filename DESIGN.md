# Design System — Health

<!-- impeccable:design-schema 1 -->
<!-- seed:2aef8bc20ff181df · mode: operate · replacement visual world (Swiss Athletic Daylight) -->

## Visual World

**Daylight Swiss Athletic Timing** — inspired by Otl Aicher's 1972 Olympic graphic system and precision Swiss split-timing sheets. Chosen to replace the prior dark-mode chartreuse/serif aesthetic with a calm, high-contrast daylight instrument made for morning check-ins and deep daily scrubbing.

## Palette & Surfaces

- **Ground:** Warm chalk paper `#F5F4EF` (`--color-canvas`)
- **Work surfaces:** Pure white `#FFFFFF` (`--color-surface`) with hairline stone dividers `#E4E2D9` (`--color-line`) and `#CFCBC0` (`--color-line-strong`); subtle recessed tint `#EEECE5` (`--color-surface-2`)
- **Committed navigation shell:** Deep architectural slate-navy `#12222B` (`--color-rail`) with `#F5F4EF` active ink, `#94A7B3` muted rail ink, and `#E54D2E` vermilion indicator detent
- **Ink:** Carbon `#14181B` (`--color-ink`), secondary slate `#525C64` (`--color-muted`), tertiary `#76808A` (`--color-faint`)
- **Primary action / accent:** Deep slate `#12222B` and signal vermilion `#E54D2E` (`--color-accent`)
- **Data series (daylight-calibrated, ≥4.5:1 text / ≥3:1 graphical contrast):**
  - Heart Rate / Effort: `#DC4528` (`--color-hr`)
  - Steps / Movement / Positive: `#16804D` (`--color-steps`)
  - Sleep: `#2563EB` (`--color-sleep`) — stages: Deep `#1D4ED8`, Light `#60A5FA`, REM `#0D9488`, Awake `#D97706`
  - HRV: `#0E7C7B` (`--color-hrv`)
  - SpO2: `#0369A1` (`--color-spo2`)
  - Energy / Calories: `#C2780A` (`--color-energy`)
  - Zones: `#D95D2B` (`--color-zones`)
  - Respiratory: `#0891B2` (`--color-resp`)
  - Skin Temp: `#BE185D` (`--color-temp`)

## Typography

- **Display & UI:** `Plus Jakarta Sans` (400–700). Headings lead directly with clear size/weight steps (`-0.025em` tracking floor) — **no eyebrows or kickers above headings**.
- **Numeric & CLI:** `JetBrains Mono` reserved strictly for tabular telemetry values, clock timestamps, dates, and the MCP CLI playground (`tabular-nums`).

## Signature Move

The **24-Hour Circadian Split Strip** — a full-width calibrated 00:00–24:00 timing band showing sleep stages, intraday heart rate elevation, step density, and workout split markers on a single aligned time axis, backed by directional `document.startViewTransition` page & day animations and a read-through prefetch cache.

## Brand Mark

**Circadian Horizon Mark** (`BrandMark.tsx`, `public/favicon.svg`, `public/logo.png`) — two balanced offset geometric arcs (daylight alabaster above, sleep cobalt below) separated by a crisp horizon with a single vermilion vital dot on `#12222B`. Zero EKG zigzags, zero medical crosses, zero letters.
