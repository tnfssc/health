# Health (`health.sharath.page`)

Personal wearable health explorer & single-tool CLI-style MCP server running on **Cloudflare Workers + D1**.

## Architecture

- **Cloudflare Workers + Vite** (`cloudflare.config.ts`, `vite.config.ts`) — single Worker serving both the React SPA (`src/client/`) via Workers Static Assets and the Hono API/Auth/MCP backend (`src/server/`).
- **Cloudflare D1 + Drizzle ORM** (`src/server/db/schema.ts`, `drizzle/0001_init.sql`) — normalized multi-source store (`daily_metrics`, `sleep_sessions`, `sleep_stages`, `intraday_buckets`, `workouts`, `body_measurements`, `data_sources`, `users`, `oauth_*`, `api_keys`).
- **Pre-created Invite-Only Auth** — users must exist in `users` (`status = 'active'`) before signing in with Google (`openid email`). Health data OAuth is a separate step inside Sources so non-invited visitors never touch the Google Health API user cap.
- **Single-Tool CLI-Style MCP (`/mcp`)** — exposes one read-only tool `health({ command: string })` with OAuth 2.1 (DCR + PKCE S256) and Personal API Key Bearer auth.

## Commands

- `pnpm dev` — local Vite + Cloudflare Workers dev server
- `pnpm check` — typecheck, unit tests, and production Vite/Worker build
- `pnpm db:migrate:remote` — apply D1 migrations via `cf d1 migrations apply`
- `pnpm deploy` — deploy to `https://health.sharath.page` via `cf deploy`
- `pnpm user:add <email> [admin]` / `pnpm user:list` / `pnpm user:disable <email>` — manage pre-created invite-only users in D1

## Rules

- Never log or return OAuth tokens, client secrets, API keys, or encryption keys.
- Keep `src/server/` Web-Standard (Web Crypto, `fetch`, D1) for Cloudflare Workers compatibility.
