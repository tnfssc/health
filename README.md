<p align="center">
  <a href="./assets/launch.mp4">
    <img src="./assets/launch-preview.gif" alt="Health — 20s launch demo (click for 1080p MP4)" width="800" />
  </a>
</p>

<h1 align="center">Health</h1>
<p align="center">
  A private, invite-only wearable health explorer &amp; single-tool CLI-style MCP server running on <strong>Cloudflare Workers + D1</strong>.<br/>
  Live at <a href="https://health.sharath.page"><code>health.sharath.page</code></a> · <a href="./assets/launch.mp4">Watch 1080p launch video (MP4)</a>
</p>

---

## Highlights

- **True Black Biometric Explorer** — Mobile-first True Black Swiss Athletic UI (`#000000` OLED ground, `Plus Jakarta Sans` + `JetBrains Mono`, Open Dial brand mark), bespoke lightweight SVG visualizations (zero heavy chart deps), View Transitions API (`document.startViewTransition`), read-through prefetch cache, and layout-matched shimmer skeletons.
  - **Today (Overview):** Daily metrics with 14-day sparklines, paired device battery badge, latest sleep architecture, recent workouts.
  - **What Happened (Day Inspector):** Interactive 24-hour heart rate curve + step bursts + workout windows, minute-level interactive **Sleep Hypnogram** (`Awake / REM / Light / Deep`), and 30-day rolling baseline deltas.
  - **Trends & Correlations:** 7d / 14d / 30d / 90d charts with optional dual-axis metric overlay (e.g. sleep duration vs. HRV/RHR) and body measurement history.
  - **Workouts:** Filterable workout log with day-timeline drill-down and live GPS route export.
  - **Private Member Leaderboard:** Opt-out collaborative highlights board (steps, average sleep, active minutes, workouts, streaks) visible only to signed-in members.
- **Single-Tool CLI-Style MCP (`/mcp`)** — Exposes **one read-only tool** `health({ command: string })` instead of dozens of raw wearable endpoints. Supports **OAuth 2.1 (DCR + PKCE S256)** and revocable **Personal API Keys (`hk_...`)**, plus a live interactive CLI playground in the web app.
- **Pre-Created Invite-Only Auth** — Admins pre-create accounts by email in Cloudflare D1. Web sign-in (`openid email`) is separated from Google Health OAuth so non-invited visitors never touch restricted Google Health scopes.
- **Multi-Source Normalized Store** — Syncs **Google Health** (Fitbit, Fitbit Air, Pixel Watch) every 30 minutes via Cloudflare Cron, and includes an **Apple Health webhook ingest** (`POST /api/ingest/apple-health`) compatible with *Health Auto Export* and *iOS Shortcuts*.

---

## Single-Tool MCP Commands

Connect `https://health.sharath.page/mcp` in **Claude (web / mobile / desktop)**, **ChatGPT**, **Claude Code**, or **Cursor**, then run commands through the single `health` tool:

```text
help                                  Commands, connected sources, and available date range
today                                 Latest day snapshot + device battery
day 2026-12-09                        Full day deep dive (vitals vs 30d baselines, sleep, workouts, hourly timeline)
summary --days 14                     Compact daily table (or: summary 2026-12-01..2026-12-10)
sleep --days 7 --stages               Sleep nights with minute-by-minute stage transitions
vitals --days 30                      Resting HR, HRV (avg + deep RMSSD), SpO2, respiratory rate, skin temp
hr 2026-12-09 --intraday              15-minute intraday HR & step buckets
workouts --limit 10                   Recent exercise sessions
body                                  Weight & height history
trends hrv --days 30                  Avg, min, max, best day, and sparkline
compare 2026-11-26..12-02 12-03..09   Compare two date ranges side by side
sources                               Connected providers & paired devices
sync                                  Force-pull fresh data from connected sources now
```

Append `--json` to any command for structured JSON output.

---

## Apple Health Webhook Setup

Apple HealthKit has no cloud REST API. iPhone / Apple Watch users can generate a per-user ingest token in **Sources → Apple Health (Webhook)** and POST Health Auto Export JSON (or a simple iOS Shortcut JSON body) to:

```http
POST https://health.sharath.page/api/ingest/apple-health
Authorization: Bearer ah_<your-token>
Content-Type: application/json
```

---

## User Management (Invite-Only)

Accounts must be pre-created in Cloudflare D1 before a user can sign in:

```sh
pnpm user:add alice@gmail.com          # enable a user
pnpm user:add owner@gmail.com admin    # enable an admin
pnpm user:list                         # view all users
pnpm user:disable alice@gmail.com      # revoke web & MCP access immediately
```

---

## Local Development & Deployment

Prerequisites: Node 24, `pnpm`, and Cloudflare `cf` CLI (`mise install`).

```sh
pnpm install
cp .env.example .env.local             # fill Google OAuth + encryption/session secrets
pnpm db:migrate:local
pnpm dev
```

Verify & deploy to Cloudflare Workers (`health.sharath.page`):

```sh
pnpm check                             # tsc + vitest + vite build
pnpm db:migrate:remote                 # apply D1 migrations
cf deploy --prebuilt                   # deploy Worker + static assets
```

To update production Worker secrets:

```sh
cf deploy --prebuilt --secrets-file .tmp/cf-health-secrets.json
```

---

## Agent Docs & Skills

- [AGENTS.md](./AGENTS.md) — Repo architecture, rules, and commands
- [.agents/notes/architecture/overview.md](./.agents/notes/architecture/overview.md) — Auth separation, multi-source schema, and sync design
- [.agents/notes/frontend/design-system.md](./.agents/notes/frontend/design-system.md) — Visual tokens, View Transitions, and loading patterns
- [.agents/skills/health-mcp/SKILL.md](./.agents/skills/health-mcp/SKILL.md) — Agent guide for querying the `health` MCP tool
- [.agents/skills/health-ops/SKILL.md](./.agents/skills/health-ops/SKILL.md) — Operator guide for D1 migrations, users, secrets, and deploys
