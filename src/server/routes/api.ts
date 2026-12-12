import { and, desc, eq } from "drizzle-orm";
import type { Context, Hono } from "hono";
import { z } from "zod";
import {
  buildGoogleAuthUrl,
  exchangeGoogleCode,
  fetchGoogleUserInfo,
  GOOGLE_HEALTH_READ_SCOPES,
  GOOGLE_IDENTITY_SCOPES,
  revokeGoogleToken,
} from "../auth/google.ts";
import { renderStatusHtml } from "../auth/oauth-server.ts";
import { clearSessionCookie, readSession, setSessionCookie } from "../auth/session.ts";
import { decryptSecret, encryptSecret, randomToken, sha256Hex } from "../crypto.ts";
import { getDb } from "../db/index.ts";
import { apiKeys, dataSources, oauthCodes, oauthPending, oauthTokens, users } from "../db/schema.ts";
import type { AppEnv } from "../env.ts";
import { publicUrl } from "../env.ts";
import { runHealthCli } from "../mcp/cli.ts";
import { exportGoogleExerciseTcx } from "../providers/google-health.ts";
import {
  getBodyMeasurements,
  getConnectedSources,
  getDailyMetricsRange,
  getDayDetail,
  getLeaderboard,
  getOverview,
  getSleepSessionsWithStages,
  getWorkoutsList,
  syncUserSources,
  toUserProfile,
} from "../sync/engine.ts";

const PENDING_TTL_MS = 10 * 60 * 1000;
const CODE_TTL_MS = 5 * 60 * 1000;

async function requireUser(c: Context<{ Bindings: AppEnv }>) {
  const session = await readSession(c);
  if (!session) return null;
  const db = getDb(c.env.DB);
  const u = await db.select().from(users).where(eq(users.id, session.userId)).get();
  if (!u || u.status !== "active") return null;
  return u;
}

export function registerAuthAndApiRoutes(app: Hono<{ Bindings: AppEnv }>): void {
  // ── Web App Google Sign-In (`openid email profile` ONLY — gated by pre-created `users` table) ──
  app.get("/auth/google/start", async (c) => {
    const state = randomToken(24);
    const verifier = randomToken(32);
    await getDb(c.env.DB).insert(oauthPending).values({
      state,
      kind: "app_login",
      userId: null,
      clientId: null,
      redirectUri: null,
      codeChallenge: null,
      clientState: null,
      googleVerifier: verifier,
      expiresAt: Date.now() + PENDING_TTL_MS,
    });
    const url = await buildGoogleAuthUrl({
      env: c.env,
      callbackPath: "/auth/google/callback",
      state,
      codeVerifier: verifier,
      scopes: GOOGLE_IDENTITY_SCOPES,
      offline: false,
    });
    return c.redirect(url, 302);
  });

  app.get("/auth/google/callback", async (c) => {
    const q = c.req.query();
    const state = q["state"];
    const code = q["code"];
    const error = q["error"];

    if (error) {
      return c.redirect(`/?auth_error=${encodeURIComponent(error)}`, 302);
    }
    if (!state || !code) {
      return renderStatusHtml("Sign-in failed", "Missing Google OAuth response parameters.");
    }

    const db = getDb(c.env.DB);
    const pending = await db
      .select()
      .from(oauthPending)
      .where(eq(oauthPending.state, state))
      .get();
    if (pending) {
      await db.delete(oauthPending).where(eq(oauthPending.state, state));
    }
    if (!pending || pending.expiresAt <= Date.now()) {
      return renderStatusHtml("Sign-in expired", "That login link expired. Please try again.");
    }

    const tokens = await exchangeGoogleCode({
      env: c.env,
      code,
      codeVerifier: pending.googleVerifier,
      callbackPath: "/auth/google/callback",
    });
    const info = await fetchGoogleUserInfo(tokens.access_token);

    // STRICT INVITE-ONLY CHECK: user MUST be pre-created in `users` table by email!
    const existing = await db.select().from(users).where(eq(users.email, info.email)).get();
    if (!existing || existing.status !== "active") {
      if (pending.kind === "mcp_authorize") {
        return renderStatusHtml(
          "Invite-only access",
          `No pre-created account exists for ${info.email}. Ask the admin to enable your email first.`,
          403,
        );
      }
      return c.redirect(`/?auth_error=not_invited&email=${encodeURIComponent(info.email)}`, 302);
    }

    const now = Date.now();
    await c.env.DB.prepare(
      "UPDATE users SET google_sub = ?, name = COALESCE(?, name), avatar_url = COALESCE(?, avatar_url), updated_at = ? WHERE id = ?",
    )
      .bind(info.sub, info.name, info.picture, now, existing.id)
      .run();

    await setSessionCookie(c, existing.id, existing.email);

    if (
      pending.kind === "mcp_authorize" &&
      pending.clientId &&
      pending.redirectUri &&
      pending.codeChallenge
    ) {
      const mcpCode = randomToken(32);
      await db.insert(oauthCodes).values({
        codeHash: await sha256Hex(mcpCode),
        userId: existing.id,
        clientId: pending.clientId,
        redirectUri: pending.redirectUri,
        codeChallenge: pending.codeChallenge,
        expiresAt: now + CODE_TTL_MS,
      });
      const dest = new URL(pending.redirectUri);
      dest.searchParams.set("code", mcpCode);
      if (pending.clientState) dest.searchParams.set("state", pending.clientState);
      dest.searchParams.set("iss", publicUrl(c.env));
      return c.redirect(dest.toString(), 302);
    }

    return c.redirect("/", 302);
  });

  app.post("/auth/logout", (c) => {
    clearSessionCookie(c);
    return c.json({ ok: true });
  });

  // ── Connect Google Health Data Source (separate OAuth flow — ONLY reachable by allowlisted users!) ──
  app.get("/sources/google-health/connect", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.redirect("/?auth_error=login_required", 302);

    const state = randomToken(24);
    const verifier = randomToken(32);
    await getDb(c.env.DB).insert(oauthPending).values({
      state,
      kind: "source_google_health",
      userId: user.id,
      clientId: null,
      redirectUri: null,
      codeChallenge: null,
      clientState: null,
      googleVerifier: verifier,
      expiresAt: Date.now() + PENDING_TTL_MS,
    });

    const url = await buildGoogleAuthUrl({
      env: c.env,
      callbackPath: "/sources/google-health/callback",
      state,
      codeVerifier: verifier,
      scopes: GOOGLE_HEALTH_READ_SCOPES,
      offline: true,
      loginHint: user.email,
    });
    return c.redirect(url, 302);
  });

  app.get("/sources/google-health/callback", async (c) => {
    const q = c.req.query();
    const state = q["state"];
    const code = q["code"];
    const error = q["error"];
    if (error) return c.redirect(`/sources?error=${encodeURIComponent(error)}`, 302);
    if (!state || !code) return c.redirect("/sources?error=missing_params", 302);

    const db = getDb(c.env.DB);
    const pending = await db
      .select()
      .from(oauthPending)
      .where(eq(oauthPending.state, state))
      .get();
    if (pending) await db.delete(oauthPending).where(eq(oauthPending.state, state));
    if (!pending || pending.kind !== "source_google_health" || !pending.userId || pending.expiresAt <= Date.now()) {
      return c.redirect("/sources?error=expired", 302);
    }

    const tokens = await exchangeGoogleCode({
      env: c.env,
      code,
      codeVerifier: pending.googleVerifier,
      callbackPath: "/sources/google-health/callback",
    });

    const now = Date.now();
    const accessEnc = await encryptSecret(tokens.access_token, c.env.TOKEN_ENCRYPTION_KEY);
    const existing = await db
      .select()
      .from(dataSources)
      .where(and(eq(dataSources.userId, pending.userId), eq(dataSources.provider, "google_health")))
      .get();

    const refreshEnc = tokens.refresh_token
      ? await encryptSecret(tokens.refresh_token, c.env.TOKEN_ENCRYPTION_KEY)
      : existing?.refreshTokenEnc ?? null;

    if (!refreshEnc) {
      return c.redirect("/sources?error=no_refresh_token", 302);
    }

    const sourceId = existing?.id ?? crypto.randomUUID();
    await c.env.DB.prepare(
      `INSERT INTO data_sources (
        id, user_id, provider, status, refresh_token_enc, access_token_enc, access_expires_at,
        scopes, created_at, updated_at
      ) VALUES (?, ?, 'google_health', 'connected', ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, provider) DO UPDATE SET
        status = 'connected',
        refresh_token_enc = excluded.refresh_token_enc,
        access_token_enc = excluded.access_token_enc,
        access_expires_at = excluded.access_expires_at,
        scopes = excluded.scopes,
        last_sync_error = NULL,
        updated_at = excluded.updated_at`,
    )
      .bind(
        sourceId,
        pending.userId,
        refreshEnc,
        accessEnc,
        now + tokens.expires_in * 1000,
        tokens.scope ?? GOOGLE_HEALTH_READ_SCOPES.join(" "),
        now,
        now,
      )
      .run();

    // Run initial 30-day backfill + 7-day intraday sync right away!
    await syncUserSources(c.env, pending.userId, { days: 30, intradayDays: 7 });

    return c.redirect("/?connected=google_health", 302);
  });

  // ── Authenticated JSON API for Web Explorer ──
  const api = app.basePath("/api");

  api.get("/me", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ authenticated: false, user: null });
    return c.json({ authenticated: true, user: toUserProfile(user) });
  });

  api.patch("/me/privacy", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const parsed = z.object({ leaderboardVisible: z.boolean() }).safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Invalid request" }, 400);
    await c.env.DB.prepare("UPDATE users SET leaderboard_visible = ?, updated_at = ? WHERE id = ?")
      .bind(parsed.data.leaderboardVisible ? 1 : 0, Date.now(), user.id)
      .run();
    return c.json({ leaderboardVisible: parsed.data.leaderboardVisible });
  });

  api.get("/leaderboard", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const days = Number(c.req.query("days") ?? 7) || 7;
    const data = await getLeaderboard(c.env, user.id, days);
    return c.json(data);
  });

  api.get("/overview", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const data = await getOverview(c.env, user.id, toUserProfile(user));
    return c.json(data);
  });

  api.get("/day/:date", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const date = c.req.param("date");
    const detail = await getDayDetail(c.env, user.id, date === "latest" ? undefined : date);
    return c.json(detail);
  });

  api.get("/trends", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const days = Math.min(Math.max(Number(c.req.query("days") ?? 30) || 30, 7), 90);
    const [rawDays, sleep, body] = await Promise.all([
      getDailyMetricsRange(c.env, user.id, { limit: days }),
      getSleepSessionsWithStages(c.env, user.id, { limit: Math.min(days, 30), includeStages: false }),
      getBodyMeasurements(c.env, user.id),
    ]);
    return c.json({ days: rawDays.reverse(), sleepSessions: sleep, body });
  });

  api.get("/workouts", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const list = await getWorkoutsList(c.env, user.id, { limit: 60 });
    return c.json({ workouts: list });
  });

  api.get("/workouts/:externalId/tcx", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const db = getDb(c.env.DB);
    const source = await db
      .select()
      .from(dataSources)
      .where(and(eq(dataSources.userId, user.id), eq(dataSources.provider, "google_health")))
      .get();
    if (!source) return c.json({ error: "Google Health not connected" }, 404);
    const tcx = await exportGoogleExerciseTcx(c.env, source, c.req.param("externalId"));
    return new Response(tcx, {
      headers: {
        "content-type": "application/vnd.garmin.tcx+xml; charset=utf-8",
        "content-disposition": `attachment; filename="workout-${c.req.param("externalId")}.tcx"`,
      },
    });
  });

  api.get("/sources", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const sources = await getConnectedSources(c.env, user.id);
    return c.json({ sources, publicUrl: publicUrl(c.env) });
  });

  api.post("/sync", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const body = (await c.req.json().catch(() => ({}))) as { days?: number; intradayDays?: number };
    const results = await syncUserSources(c.env, user.id, {
      days: body.days ?? 30,
      intradayDays: body.intradayDays ?? 7,
    });
    return c.json({ ok: true, results });
  });

  api.delete("/sources/:provider", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const provider = c.req.param("provider");
    const db = getDb(c.env.DB);
    const existing = await db
      .select()
      .from(dataSources)
      .where(and(eq(dataSources.userId, user.id), eq(dataSources.provider, provider)))
      .get();
    if (existing?.refreshTokenEnc) {
      const rt = await decryptSecret(existing.refreshTokenEnc, c.env.TOKEN_ENCRYPTION_KEY).catch(() => null);
      if (rt) await revokeGoogleToken(rt);
    }
    await db
      .delete(dataSources)
      .where(and(eq(dataSources.userId, user.id), eq(dataSources.provider, provider)));
    return c.json({ ok: true });
  });

  // Generate or rotate Apple Health webhook ingest token
  api.post("/sources/apple-health/token", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const rawToken = `ah_${randomToken(24)}`;
    const hash = await sha256Hex(rawToken);
    const now = Date.now();
    await c.env.DB.prepare(
      `INSERT INTO data_sources (id, user_id, provider, status, ingest_token_hash, created_at, updated_at)
       VALUES (?, ?, 'apple_health', 'connected', ?, ?, ?)
       ON CONFLICT(user_id, provider) DO UPDATE SET
         status = 'connected',
         ingest_token_hash = excluded.ingest_token_hash,
         updated_at = excluded.updated_at`,
    )
      .bind(crypto.randomUUID(), user.id, hash, now, now)
      .run();
    return c.json({
      token: rawToken,
      webhookUrl: `${publicUrl(c.env)}/api/ingest/apple-health`,
    });
  });

  // Interactive MCP CLI playground in the web UI
  api.post("/mcp/eval", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const parsed = z.object({ command: z.string().max(400) }).safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Invalid command" }, 400);
    const output = await runHealthCli(c.env, user.id, parsed.data.command);
    return c.json({ output });
  });

  // Personal API Keys + Connected OAuth Sessions management
  api.get("/mcp/credentials", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const db = getDb(c.env.DB);
    const [keys, tokens] = await Promise.all([
      db
        .select({
          id: apiKeys.id,
          name: apiKeys.name,
          prefix: apiKeys.prefix,
          lastUsedAt: apiKeys.lastUsedAt,
          createdAt: apiKeys.createdAt,
        })
        .from(apiKeys)
        .where(eq(apiKeys.userId, user.id))
        .orderBy(desc(apiKeys.createdAt))
        .all(),
      db
        .select({
          clientId: oauthTokens.clientId,
          clientName: oauthTokens.clientName,
          createdAt: oauthTokens.createdAt,
          expiresAt: oauthTokens.expiresAt,
        })
        .from(oauthTokens)
        .where(and(eq(oauthTokens.userId, user.id), eq(oauthTokens.kind, "refresh")))
        .orderBy(desc(oauthTokens.createdAt))
        .all(),
    ]);
    return c.json({
      mcpUrl: `${publicUrl(c.env)}/mcp`,
      apiKeys: keys,
      oauthSessions: tokens,
    });
  });

  api.post("/mcp/keys", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const parsed = z
      .object({ name: z.string().trim().min(1).max(60) })
      .safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Key name is required" }, 400);

    const raw = `hk_${randomToken(28)}`;
    const id = crypto.randomUUID();
    const now = Date.now();
    await getDb(c.env.DB).insert(apiKeys).values({
      id,
      userId: user.id,
      name: parsed.data.name,
      prefix: raw.slice(0, 10),
      keyHash: await sha256Hex(raw),
      lastUsedAt: null,
      createdAt: now,
    });
    return c.json({ id, name: parsed.data.name, prefix: raw.slice(0, 10), key: raw, createdAt: now }, 201);
  });

  api.delete("/mcp/keys/:id", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    await getDb(c.env.DB)
      .delete(apiKeys)
      .where(and(eq(apiKeys.id, c.req.param("id")), eq(apiKeys.userId, user.id)));
    return c.json({ ok: true });
  });

  api.delete("/mcp/oauth/:clientId", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    await getDb(c.env.DB)
      .delete(oauthTokens)
      .where(and(eq(oauthTokens.clientId, c.req.param("clientId")), eq(oauthTokens.userId, user.id)));
    return c.json({ ok: true });
  });

  // 1-click Wipe All Health Data (keeps allowlisted user account intact, disconnects sources & clears cached data)
  api.post("/account/wipe", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const db = getDb(c.env.DB);
    const sources = await db.select().from(dataSources).where(eq(dataSources.userId, user.id)).all();
    for (const s of sources) {
      if (s.refreshTokenEnc) {
        const rt = await decryptSecret(s.refreshTokenEnc, c.env.TOKEN_ENCRYPTION_KEY).catch(() => null);
        if (rt) await revokeGoogleToken(rt);
      }
    }
    await c.env.DB.batch([
      c.env.DB.prepare("DELETE FROM sleep_stages WHERE user_id = ?").bind(user.id),
      c.env.DB.prepare("DELETE FROM sleep_sessions WHERE user_id = ?").bind(user.id),
      c.env.DB.prepare("DELETE FROM intraday_buckets WHERE user_id = ?").bind(user.id),
      c.env.DB.prepare("DELETE FROM workouts WHERE user_id = ?").bind(user.id),
      c.env.DB.prepare("DELETE FROM body_measurements WHERE user_id = ?").bind(user.id),
      c.env.DB.prepare("DELETE FROM daily_metrics WHERE user_id = ?").bind(user.id),
      c.env.DB.prepare("DELETE FROM data_sources WHERE user_id = ?").bind(user.id),
      c.env.DB.prepare("DELETE FROM oauth_tokens WHERE user_id = ?").bind(user.id),
      c.env.DB.prepare("DELETE FROM api_keys WHERE user_id = ?").bind(user.id),
    ]);
    return c.json({ ok: true });
  });
}
