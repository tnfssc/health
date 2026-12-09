// Local server: `pnpm dev`. Without DATABASE_URL it keeps data in PGlite under .tmp/.
import { serve } from "@hono/node-server";
import pkg from "mcp-google-health/package.json" with { type: "json" };
import { createApp } from "./create-app.ts";
import { loadConfig } from "./config.ts";
import { connectPglite, connectPostgres } from "./db.ts";

const config = loadConfig();
const port = Number(new URL(config.publicUrl).port || 8787);
const app = createApp({
  config,
  version: pkg.version,
  connect: () =>
    config.databaseUrl ? connectPostgres(config.databaseUrl) : connectPglite(".tmp/pglite"),
});
serve({ fetch: app.fetch, port }, () => console.log(`Listening on ${config.publicUrl}`));
