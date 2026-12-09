// Vercel entry: Vercel's Hono preset serves this module's default export.
import pkg from "mcp-google-health/package.json" with { type: "json" };
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { connectPostgres } from "./db.ts";

const config = loadConfig();
const databaseUrl = config.databaseUrl;
if (!databaseUrl) throw new Error("DATABASE_URL is required in production.");

export default createApp({
  config,
  version: pkg.version,
  connect: () => connectPostgres(databaseUrl),
});
