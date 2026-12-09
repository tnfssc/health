// Vercel entry: Vercel's Hono preset detects entrypoints that import `hono`
// and serves the module's default export.
import type { Hono } from "hono";
import pkg from "mcp-google-health/package.json" with { type: "json" };
import { createApp } from "./create-app.ts";
import { loadConfig } from "./config.ts";
import { connectPostgres } from "./db.ts";

const config = loadConfig();
const databaseUrl = config.databaseUrl;
if (!databaseUrl) throw new Error("DATABASE_URL is required in production.");

const app: Hono = createApp({
  config,
  version: pkg.version,
  connect: () => connectPostgres(databaseUrl),
});

export default app;
