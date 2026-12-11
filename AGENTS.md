# Health (`health.sharath.page`)

Personal wearable health explorer & single-tool CLI-style MCP server running on **Cloudflare Workers + Cloudflare D1**.

## Architecture

- **Cloudflare Workers + Vite** (`cloudflare.config.ts`, `vite.config.ts`) — single Worker (`health`) serving both the React SPA (`src/client/`) via Workers Static Assets and the Hono API / OAuth / MCP backend (`src/server/`), plus a 30-minute auto-sync cron trigger (`*/30 * * * *`).
- **Cloudflare D1 + Drizzle ORM** (`src/server/db/schema.ts`, `drizzle/0001_init.sql`) — normalized multi-source store (`daily_metrics`, `sleep_sessions`, `sleep_stages`, `intraday_buckets`, `workouts`, `body_measurements`, `data_sources`, `users`, `oauth_*`, `api_keys`).
- **Pre-created Invite-Only Auth** (`src/server/routes/api.ts`) — users must exist in `users` (`status = 'active'`) before signing in with Google (`openid email profile`). Connecting Google Health (`googlehealth.*.readonly`) is a separate step inside Sources so uninvited visitors never touch the Google Health API user cap.
- **Single-Tool CLI-Style MCP (`/mcp`)** (`src/server/mcp/cli.ts`, `src/server/mcp/handler.ts`) — exposes one read-only tool `health({ command: string })` with OAuth 2.1 (RFC 7591 DCR + PKCE S256) and revocable Personal API Keys (`hk_...`).
- **Multi-Source Providers** (`src/server/providers/`) — Google Health API v4 incremental + backfill sync (`google-health.ts`) and Apple Health webhook ingest (`apple-health.ts`, `POST /api/ingest/apple-health`).
- **Frontend Design (`src/client/`, `DESIGN.md`, `PRODUCT.md`)** — True Black Swiss Athletic Timing (`#000000` OLED black ground, `#0b0b0d` carbon panels, `#1d1d22` hairlines, `#ffffff` ink, `#ff4d2d` vermilion left-bar detent, `Plus Jakarta Sans` + `JetBrains Mono`, Open Dial `BrandMark`), bespoke lightweight SVG visualizations, hash routing (`src/client/lib/router.ts`), View Transitions API (`src/client/lib/transitions.ts`), read-through cache (`src/client/lib/cache.ts`), and layout-matched skeletons (`src/client/components/Skeletons.tsx`).
- **Auto-Deploy (`.github/workflows/deploy.yml`)** — every push to `main` runs `pnpm check`, applies D1 migrations, and deploys to `https://health.sharath.page` via `cf deploy --prebuilt --force`.

## Directory Map

| Path | Owns |
| :--- | :--- |
| `cloudflare.config.ts` | Typed `cf v1.0.0` Worker config (D1 binding, `health.sharath.page`, SPA assets, cron, secrets) |
| `drizzle/` | D1 SQL migrations (applied via `cf d1 migrations apply`) |
| `src/shared/types.ts` | Shared normalized types across Worker API, CLI-MCP, and React UI |
| `src/server/` | Hono backend, Web Crypto, D1 Drizzle schema, OAuth 2.1 server, provider sync, single-tool MCP |
| `src/client/` | React 19 + Tailwind v4 biometric explorer SPA |
| `scripts/user-admin.ts` | CLI to pre-create, list, or disable invite-only users in D1 |
| `tests/` | Vitest unit tests (`cli.test.ts`, `crypto.test.ts`) |
| `.agents/notes/` | Architecture & frontend design system notes |
| `.agents/skills/` | Reusable project skills (`health-mcp`, `health-ops`) |

## Commands

- `pnpm dev` — local Vite + Cloudflare Workers dev server
- `pnpm check` — typecheck (`tsc --noEmit`), unit tests (`vitest run`), and production Vite/Worker build
- `pnpm db:migrate:local` / `pnpm db:migrate:remote` — apply D1 migrations via `cf d1 migrations apply`
- `pnpm deploy` — deploy to `https://health.sharath.page` via `cf deploy` (pass `--prebuilt --secrets-file .tmp/cf-health-secrets.json` when updating secrets)
- `pnpm user:add <email> [admin]` / `pnpm user:list` / `pnpm user:disable <email>` — manage pre-created invite-only users in D1

## Inviting a User

When asked to invite someone by email (e.g., `<email> invite this guy`), always add them directly to production Cloudflare D1 (`health-db`) for `https://health.sharath.page` — **not** Google Cloud OAuth test users or GitHub:

```sh
CI=1 pnpm user:add <email> < /dev/null && CI=1 pnpm user:list < /dev/null
```

- `scripts/user-admin.ts` runs `cf d1 query` against production D1 (`aef7811f-4033-4972-a707-675cff5b4ca9`) to upsert the user with `role = 'user'` (or `admin` if passed) and `status = 'active'`.
- Always pass `CI=1` and `< /dev/null` in agent shells so `pnpm`/`cf` run non-interactively without prompting.
- Once active, the user can sign in immediately at `https://health.sharath.page` with Google, connect their wearable under **Devices** (clicking **Advanced → Continue** if Google shows the unverified-app warning), and appear on the private opt-out **Leaderboard**.
- Make sure local `main` is up to date with `origin/main` before running ops commands.

## Rules

- Never log or return OAuth tokens, client secrets, API keys, ingest tokens, or encryption keys.
- Keep `src/server/` Web-Standard (Web Crypto, `fetch`, D1) for Cloudflare Workers compatibility — no `node:fs` or `node:crypto` in Worker runtime code.
- Use `cf` (installed via `mise` as `cloudflare-cf`), not legacy `wrangler`.
- Follow `.agents/notes/frontend/design-system.md` for any UI edits (keep View Transitions, skeletons, hash routing, and CVD-validated tokens intact).
- Before deploying, always run `pnpm check`.
