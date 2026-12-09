# Health (`health.sharath.page`)

A private, invite-only personal wearable explorer and single-tool CLI-style MCP server deployed on **Cloudflare Workers + Cloudflare D1**.

## Features

- **Deep-Dive Web Explorer:** Mobile-first dashboard with Today overview, 24-hour interactive **Day Inspector** (15-min heart rate curve + step bursts + workout windows + interactive minute-level sleep hypnogram), longitudinal **Trends & Correlations** (7d–90d with dual-metric overlays), and **Workouts** log with TCX export.
- **Single-Tool CLI-Style MCP (`/mcp`):** One self-documenting `health({ command })` tool (`help`, `today`, `day YYYY-MM-DD`, `summary`, `sleep --stages`, `vitals`, `hr --intraday`, `workouts`, `body`, `trends`, `compare`, `sources`, `sync`, `--json`). Supports OAuth 2.1 (DCR + PKCE S256) and Personal API Keys.
- **Invite-Only Gate:** Pre-create users by email in D1 (`pnpm user:add someone@gmail.com`). App sign-in (`openid email`) is separated from wearable source OAuth.
- **Multi-Source Ready:** Ships with Google Health (Fitbit, Fitbit Air, Pixel Watch) + Apple Health webhook ingest (`POST /api/ingest/apple-health` for Health Auto Export / iOS Shortcuts).

## Managing Users

```sh
pnpm user:add alice@gmail.com
pnpm user:list
pnpm user:disable alice@gmail.com
```

## Development & Deploy

```sh
pnpm install
pnpm check
pnpm db:migrate:remote
pnpm deploy
```
