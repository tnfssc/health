---
name: Hosted server architecture
description: Why the hosted app is a separate Hono app that reuses the npm package, and how auth flows.
---

The hosted product lives in `apps/hosted`, not in the spec or the two packages. It is one
deployment, not a published package, so the spec-first, TypeScript-and-Python parity rule does not
apply to it. It imports `createServer`, `createHealthApi`, and `spec` from `mcp-google-health`
through the package's library entry, and passes a filtered spec (read-only tools, no `outputPath`).

The app is its own OAuth authorization server for MCP clients (DCR, PKCE S256, rotating refresh
tokens) and delegates identity to Google. Proxying Google's tokens straight to clients was ruled
out: clients would hold Google refresh tokens, and Google does not support DCR.

Workspace consumers resolve the package's TypeScript source through the custom export condition
`mcp-google-health-source`. A plain `source` condition collided with `eventsource`, which ships its
own `source` export pointing at `.ts` inside node_modules.
