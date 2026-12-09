import { and, eq } from "drizzle-orm";
import type { Hono } from "hono";
import { sha256Hex } from "../crypto.ts";
import { getDb } from "../db/index.ts";
import { dataSources } from "../db/schema.ts";
import type { AppEnv } from "../env.ts";
import { ingestAppleHealthPayload } from "../providers/apple-health.ts";

export function registerIngestRoutes(app: Hono<{ Bindings: AppEnv }>): void {
  app.post("/api/ingest/apple-health", async (c) => {
    const auth = c.req.header("authorization") ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : c.req.header("x-ingest-token")?.trim();
    if (!token) return c.json({ error: "Missing ingest token" }, 401);

    const hash = await sha256Hex(token);
    const source = await getDb(c.env.DB)
      .select()
      .from(dataSources)
      .where(and(eq(dataSources.provider, "apple_health"), eq(dataSources.ingestTokenHash, hash)))
      .get();
    if (!source || source.status !== "connected") {
      return c.json({ error: "Invalid ingest token" }, 401);
    }

    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: "Invalid JSON payload" }, 400);

    try {
      const result = await ingestAppleHealthPayload(c.env, source.userId, body);
      await c.env.DB.prepare(
        "UPDATE data_sources SET last_sync_at = ?, last_sync_status = 'ok', last_sync_error = NULL, updated_at = ? WHERE id = ?",
      )
        .bind(Date.now(), Date.now(), source.id)
        .run();
      return c.json({ ok: true, ...result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Ingest failed";
      await c.env.DB.prepare(
        "UPDATE data_sources SET last_sync_status = 'error', last_sync_error = ?, updated_at = ? WHERE id = ?",
      )
        .bind(msg.slice(0, 200), Date.now(), source.id)
        .run();
      return c.json({ error: msg }, 400);
    }
  });
}
