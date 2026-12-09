---
name: Architecture Overview
description: Multi-source D1 schema, auth separation, Google Health sync, Apple Health ingest, and single-tool CLI MCP.
---

# Architecture — Health (`health.sharath.page`)

## Runtime & Deployment

- **Single Cloudflare Worker** configured via typed `cloudflare.config.ts` (`cf v1.0.0`) + `@cloudflare/vite-plugin` (`vite.config.ts`).
- Serves the built React SPA via Workers Static Assets (`notFoundHandling: "single-page-application"`) with `runWorkerFirst` on `/api/*`, `/auth/*`, `/oauth/*`, `/sources/*`, `/mcp`, `/.well-known/*`, `/authorize`, `/token`, `/register`, `/revoke`.
- **Custom Domain:** `health.sharath.page` (Cloudflare DNS zone `sharath.page`).
- **Cron Trigger:** `*/30 * * * *` runs incremental sync (7d daily + 3d intraday) for all connected `google_health` sources.

## Auth Separation (Protecting the 100-User Unverified Google Health Cap)

1. **App Sign-In (`/auth/google/start` → `/auth/google/callback`):** Requests `openid email profile` only. Verifies `users.email = ? AND users.status = 'active'` in D1. Unlisted visitors are rejected immediately and never touch restricted Google Health scopes.
2. **Source OAuth (`/sources/google-health/connect` → `/sources/google-health/callback`):** Only reachable by authenticated, allowlisted users. Requests the 9 `googlehealth.*.readonly` scopes with `access_type=offline`, encrypts tokens with AES-256-GCM (Web Crypto) using `TOKEN_ENCRYPTION_KEY`, and triggers an initial 30-day backfill + 7-day intraday sync.
3. **MCP Auth (`/mcp`):** Supports both OAuth 2.1 (RFC 7591 DCR + PKCE S256 + 1h access / 30d rolling refresh tokens) and Personal API Keys (`hk_...`, stored as SHA-256 hashes in `api_keys`).

## Normalized Multi-Source Data Model (`drizzle/0001_init.sql`)

All providers (Google Health today, Apple Health webhook `/api/ingest/apple-health`, future WHOOP/Withings) write into the same normalized tables:

- `daily_metrics` — 1 row per `(user_id, date)` (activity, heart, RHR, HRV, SpO2, respiratory rate, skin temp vs baseline, sleep totals).
- `sleep_sessions` + `sleep_stages` — exact sleep intervals and minute-level `AWAKE | REM | LIGHT | DEEP` transitions.
- `intraday_buckets` — 15-minute HR (avg/min/max), steps, and active kcal buckets for the 24h Day Inspector.
- `workouts` — exercise sessions with optional live TCX export (`/api/workouts/:externalId/tcx`).
- `body_measurements` — weight, height, and body fat history.

## Single-Tool CLI-Style MCP (`src/server/mcp/`)

Instead of flooding agent context with 14–47 raw wearable endpoints, `/mcp` exposes a single read-only tool `health({ command: string })`. The virtual CLI is self-documenting (`help`, `help <subcommand>`) and returns compact text or structured JSON (`--json`).
