# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are the owner and a small invite-only circle (under 100 users, matching the unverified Google Health API cap) checking personal wearable biometrics on both mobile phones and desktop browsers.

- **Situation & job (inferred after structured probe cancellation):** Quick morning and daily check-ins on sleep, recovery, and activity pace, plus deeper inspection of what happened across a specific day or multi-week trend, and easy setup of a single-tool MCP connection to Claude, ChatGPT, or Cursor.

## Product Purpose

Health (`health.sharath.page`) turns raw wearable data (Fitbit, Fitbit Air, Pixel Watch via Google Health API v4, plus Apple Health webhook ingest) into a fast, calm, deeply explorable personal web app and a single-tool CLI-style MCP server (`/mcp`). Success means a user can glance at their day, scrub into minute-level sleep stages and 15-minute heart rate / step timelines, compare multi-week trends, and connect their AI client in under a minute.

## Positioning

Unlike wearable companion apps that lock data inside proprietary mobile apps or generic MCP wrappers that dump 40+ raw API endpoints into an LLM context window, Health normalizes multi-source wearable telemetry into one private Cloudflare D1 store powering both a tactile deep-dive web explorer and a single self-documenting CLI-style MCP tool (`health({ command })`).

## Operating Context

- **Devices:** Used regularly on mobile phones (Safari/Chrome, installable PWA) and laptops/desktops.
- **Data sources:** Google Health API v4 (auto-synced every 30 min via Cloudflare Cron + manual 30d/90d sync) and Apple Health webhook ingest (`POST /api/ingest/apple-health` via Health Auto Export or iOS Shortcuts).
- **Auth & access:** Invite-only via pre-created rows in D1 `users` table (`pnpm user:add`). Web login uses Google Sign-In (`openid email profile`), strictly separated from connecting Google Health scopes.
- **MCP clients:** Claude (web/mobile/desktop), Claude Code, ChatGPT, Cursor, `mcpc` via OAuth 2.1 (DCR + PKCE S256) or revocable Personal API Keys (`hk_...`).

## Capabilities and Constraints

- **Web routes (hash-routed SPA):** Overview (`Today`), Day Inspector (`What happened`), Trends & Correlations (7d/14d/30d/90d + dual overlay + body), Workouts (filter + TCX export), Connect MCP (client tabs + API keys + OAuth sessions + live `health` CLI playground), Sources (Google Health sync/disconnect + Apple Health webhook token + 1-click Wipe All Data), and Invite-Only Landing.
- **Technical constraints:** Single Cloudflare Worker + Workers Static Assets + D1; must stay lightweight and fast (bespoke SVG visualizations, View Transitions API, layout-matched loading skeletons, zero Node-only runtime APIs in server).
- **Undecided:** Billing (explicitly excluded for now), future OAuth sources (WHOOP, Withings, Garmin).

## Brand Commitments

- **Name & domain:** Health (`health.sharath.page`).
- **Anti-references (confirmed):** Must not use generic dark-SaaS neon dashboards, cliché LLM dark-charcoal + chartreuse + Instrument Serif "log file" styling, or cliché EKG heartbeat-squiggle / medical-cross logos.

## Evidence on Hand

- Live production data synced in Cloudflare D1 (`health-db`): 30 days daily metrics, 12 sleep nights (339 minute-level sleep stage intervals), 548 intraday 15-min HR/step buckets, 25 workouts, 5 body measurements, paired Fitbit Air device telemetry.
- No marketing testimonials, pricing tiers, or customer logos (do not fabricate).

## Product Principles

1. **Clarity over decoration:** Every surface exists to answer "how did I sleep, recover, and move?" without ornament competing with the numbers.
2. **Real depth on demand:** Overview stays calm and scannable; Day Inspector and Trends reward curiosity with exact timestamps, baselines, and overlays.
3. **Mobile and desktop as equals:** Phone check-ins and desktop deep dives feel equally intentional, never squeezed or stretched.
4. **Private and user-owned:** Pre-created invites, read-only wearable scopes, revocable MCP credentials, and one-click full data wipe.
