# Hosted Google Health MCP

A multi-user, remote MCP server built on the `mcp-google-health` npm package. Users add one URL
to Claude (or any MCP client that supports OAuth), sign in with Google, and their agent can read
their Fitbit and Pixel Watch data. It is read-only.

## How it works

- `/mcp` serves Streamable HTTP, stateless, for Vercel Functions.
- The app is its own OAuth 2.1 authorization server for MCP clients: dynamic client
  registration, PKCE S256, and rotating refresh tokens. Sign-in is delegated to Google.
- Postgres stores each user's Google refresh token encrypted with AES-256-GCM. Tokens and codes
  the app issues are stored only as SHA-256 hashes. Health data is never stored or logged.
- Leaves out the write tools and the TCX export's save-to-file option.
- `/account/delete` revokes Google access and erases the user. A revoked grant also erases the
  user the next time a tool runs.

## Deploy to Vercel

The current deployment is `https://wearable-health-mcp.vercel.app` (Vercel project
`wearable-health-mcp`). Substitute it for `<your-domain>` below.

1. **Google Cloud.** In a project, enable the
   [Google Health API](https://console.cloud.google.com/apis/library/health.googleapis.com).
   Configure the OAuth consent screen as External and add `openid`, `email`, and the nine
   `googlehealth.*.readonly` scopes. Set the publishing status to **In production**. While the
   app is unverified, Google caps it at 100 users ever and shows an "unverified app" warning.
   Testing mode works too, but sign-ins expire every 7 days.
2. Create an OAuth client of type **Web application**. Add the authorized redirect URI
   `https://<your-domain>/oauth/google/callback`.
3. **Vercel.** Import the repository and set Root Directory to `apps/hosted`. Add a Postgres
   database (Neon from the Vercel Marketplace sets `DATABASE_URL`). Set these environment
   variables:

   | Variable               | Value                                                     |
   | ---------------------- | --------------------------------------------------------- |
   | `PUBLIC_URL`           | `https://<your-domain>`, no trailing slash                |
   | `GOOGLE_CLIENT_ID`     | From step 2                                               |
   | `GOOGLE_CLIENT_SECRET` | From step 2                                               |
   | `TOKEN_ENCRYPTION_KEY` | `openssl rand -base64 32`. Changing it logs everyone out. |
   | `DATABASE_URL`         | Postgres connection string                                |
   | `INVITE_CODES`         | Optional, comma-separated. Gates sign-up before Google.   |

   Tables are created on first request.

4. **Connect.** In Claude: Settings → Connectors → Add custom connector →
   `https://<your-domain>/mcp`. In Claude Code:
   `claude mcp add --transport http google-health https://<your-domain>/mcp`.

## Develop

```sh
cp .env.example .env   # fill in a Google client with http://localhost:8787/oauth/google/callback
pnpm dev               # PGlite under .tmp/ when DATABASE_URL is empty
mise run check:hosted  # lint, typecheck, and the end-to-end OAuth + MCP test
```
