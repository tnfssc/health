---
name: health-ops
description: Operate and maintain health.sharath.page on Cloudflare Workers + D1 using the `cf` CLI (users, migrations, secrets, deploys, diagnostics).
---

# Operating `health.sharath.page`

All Cloudflare operations use **`cf` (`cloudflare-cf`, managed by `mise`)** and typed `cloudflare.config.ts`. Never use legacy `wrangler` commands.

## Invite-Only User Management

Accounts are pre-created in production Cloudflare D1 (`health-db`, ID `aef7811f-4033-4972-a707-675cff5b4ca9`). When asked to invite someone by email, run this directly (no Google Cloud Console step needed):

```sh
CI=1 pnpm user:add friend@gmail.com < /dev/null && CI=1 pnpm user:list < /dev/null
```

Full command reference:

```sh
CI=1 pnpm user:add friend@gmail.com < /dev/null          # grant standard user access
CI=1 pnpm user:add owner@gmail.com admin < /dev/null     # grant admin role
CI=1 pnpm user:list < /dev/null                          # list all users and status
CI=1 pnpm user:disable friend@gmail.com < /dev/null      # revoke access (blocks web & MCP immediately)
```

Pass `--local` to target local D1 simulation. Use `CI=1` and `< /dev/null` in non-interactive shells so `pnpm`/`cf` never hang on prompts.

Once active in D1, the user can sign in right away at `https://health.sharath.page` with Google, connect their device under **Devices** (click **Advanced → Continue** if the Google OAuth app is unverified), and appear on the private **Leaderboard** (opt-out anytime).

## Database Migrations

1. Add numbered SQL migrations under `drizzle/` (e.g. `drizzle/0002_*.sql`) and keep `src/server/db/schema.ts` in sync.
2. Apply locally: `pnpm db:migrate:local`
3. Apply to production D1: `CI=1 pnpm db:migrate:remote < /dev/null`

## Build, Verify & Deploy

```sh
pnpm check                                                                 # tsc + vitest + vite build
CI=1 cf deploy --prebuilt --secrets-file .tmp/cf-health-secrets.json       # deploy with secrets
CI=1 cf deploy --prebuilt                                                  # deploy code/assets only (keeps existing secrets)
```

## Rotating Secrets

Update `.tmp/cf-health-secrets.json` (gitignored, mode `0600`) with keys `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `SESSION_SECRET` and run:

```sh
CI=1 cf deploy --prebuilt --secrets-file .tmp/cf-health-secrets.json
```

Warning: rotating `TOKEN_ENCRYPTION_KEY` invalidates stored Google refresh tokens (users must reconnect Google Health in Sources). Rotating `SESSION_SECRET` signs out web browser sessions.

## Quick Production Diagnostics

```sh
cf d1 query aef7811f-4033-4972-a707-675cff5b4ca9 --sql "SELECT provider, status, last_sync_status, last_sync_error, datetime(last_sync_at/1000, 'unixepoch') AS synced FROM data_sources;"
```
