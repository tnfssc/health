import { eq } from "drizzle-orm";
import type { Context, Hono } from "hono";
import { z } from "zod";
import {
  constantTimeEqual,
  pkceS256,
  randomToken,
  sha256Hex,
} from "../crypto.ts";
import { getDb } from "../db/index.ts";
import { apiKeys, oauthClients, oauthCodes, oauthPending, oauthTokens, users } from "../db/schema.ts";
import type { AppEnv } from "../env.ts";
import { mcpResourceUrl, publicUrl } from "../env.ts";
import { buildGoogleAuthUrl, GOOGLE_IDENTITY_SCOPES } from "./google.ts";
import { readSession } from "./session.ts";

const ACCESS_TTL_MS = 60 * 60 * 1000; // 1 hour
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days rolling
const CODE_TTL_MS = 5 * 60 * 1000;
const PENDING_TTL_MS = 10 * 60 * 1000;

function isValidRedirectUri(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol === "https:") return true;
    if (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderStatusHtml(title: string, body: string, status = 400): Response {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#090b10;color:#e4e4e7;display:grid;place-items:center;min-height:100vh;margin:0;padding:1.5rem}.card{max-width:28rem;background:#111520;border:1px solid #27272a;border-radius:16px;padding:1.75rem}h1{margin:0 0 .75rem;font-size:1.25rem;color:#fff}p{margin:0;color:#a1a1aa;line-height:1.55}a{color:#34d399}</style></head><body><div class="card"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(body)}</p></div></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

export async function authenticateMcpBearer(
  env: AppEnv,
  authHeader: string | undefined,
): Promise<{ userId: string; authType: "oauth" | "api_key" } | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const db = getDb(env.DB);
  const now = Date.now();
  const hash = await sha256Hex(token);

  // 1. Check Personal API Key (`hk_...`)
  if (token.startsWith("hk_")) {
    const keyRow = await db.select().from(apiKeys).where(eq(apiKeys.keyHash, hash)).get();
    if (!keyRow) return null;
    const user = await db.select().from(users).where(eq(users.id, keyRow.userId)).get();
    if (!user || user.status !== "active") return null;
    if (!keyRow.lastUsedAt || now - keyRow.lastUsedAt > 60 * 60 * 1000) {
      await env.DB.prepare("UPDATE api_keys SET last_used_at = ? WHERE id = ?")
        .bind(now, keyRow.id)
        .run();
    }
    return { userId: user.id, authType: "api_key" };
  }

  // 2. Check OAuth Access Token
  const tok = await db.select().from(oauthTokens).where(eq(oauthTokens.tokenHash, hash)).get();
  if (!tok || tok.kind !== "access" || tok.expiresAt <= now) return null;
  const user = await db.select().from(users).where(eq(users.id, tok.userId)).get();
  if (!user || user.status !== "active") return null;
  return { userId: user.id, authType: "oauth" };
}

export function registerOAuthRoutes(app: Hono<{ Bindings: AppEnv }>): void {
  // RFC 9728 Protected Resource Metadata
  const protectedResource = (c: Context<{ Bindings: AppEnv }>) =>
    c.json({
      resource: mcpResourceUrl(c.env),
      authorization_servers: [publicUrl(c.env)],
      scopes_supported: ["health.read"],
      bearer_methods_supported: ["header"],
      resource_name: "Health",
      resource_documentation: `${publicUrl(c.env)}/connect`,
    });

  app.get("/.well-known/oauth-protected-resource", protectedResource);
  app.get("/.well-known/oauth-protected-resource/mcp", protectedResource);

  // RFC 8414 Authorization Server Metadata
  app.get("/.well-known/oauth-authorization-server", (c) => {
    const base = publicUrl(c.env);
    return c.json({
      issuer: base,
      authorization_endpoint: `${base}/authorize`,
      token_endpoint: `${base}/token`,
      registration_endpoint: `${base}/register`,
      revocation_endpoint: `${base}/revoke`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      revocation_endpoint_auth_methods_supported: ["none"],
      scopes_supported: ["health.read"],
    });
  });

  // Dynamic Client Registration (RFC 7591)
  app.post("/register", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = z
      .object({
        redirect_uris: z.array(z.string()).min(1).max(10),
        client_name: z.string().max(120).optional(),
      })
      .safeParse(body);
    if (!parsed.success || !parsed.data.redirect_uris.every(isValidRedirectUri)) {
      return c.json(
        { error: "invalid_redirect_uri", error_description: "Redirect URIs must be HTTPS or loopback HTTP." },
        400,
      );
    }
    const clientId = crypto.randomUUID();
    const now = Date.now();
    await getDb(c.env.DB).insert(oauthClients).values({
      clientId,
      clientName: parsed.data.client_name ?? null,
      redirectUris: JSON.stringify(parsed.data.redirect_uris),
      createdAt: now,
    });
    return c.json(
      {
        client_id: clientId,
        client_id_issued_at: Math.floor(now / 1000),
        client_name: parsed.data.client_name,
        redirect_uris: parsed.data.redirect_uris,
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      },
      201,
    );
  });

  // Authorization Endpoint (OAuth 2.1 + PKCE S256)
  app.get("/authorize", async (c) => {
    const q = c.req.query();
    const clientId = q["client_id"];
    const redirectUri = q["redirect_uri"];
    const responseType = q["response_type"];
    const codeChallenge = q["code_challenge"];
    const method = q["code_challenge_method"];
    const clientState = q["state"] ?? null;

    if (
      responseType !== "code" ||
      !clientId ||
      !redirectUri ||
      !codeChallenge ||
      codeChallenge.length < 43 ||
      method !== "S256"
    ) {
      return renderStatusHtml(
        "Invalid authorization request",
        "Missing or invalid OAuth parameters (PKCE S256 is required).",
      );
    }

    const db = getDb(c.env.DB);
    const client = await db
      .select()
      .from(oauthClients)
      .where(eq(oauthClients.clientId, clientId))
      .get();
    if (!client) {
      return renderStatusHtml(
        "Unknown MCP client",
        "This MCP client is not registered. Remove and re-add the server in your AI app.",
      );
    }
    const allowed = JSON.parse(client.redirectUris) as string[];
    if (!allowed.includes(redirectUri)) {
      return renderStatusHtml("Invalid redirect URI", "The redirect URI does not match registration.");
    }

    // If user is already signed in to the web app, issue an authorization code directly after verifying active status!
    const session = await readSession(c);
    if (session) {
      const user = await db.select().from(users).where(eq(users.id, session.userId)).get();
      if (user && user.status === "active") {
        const code = randomToken(32);
        await db.insert(oauthCodes).values({
          codeHash: await sha256Hex(code),
          userId: user.id,
          clientId,
          redirectUri,
          codeChallenge,
          expiresAt: Date.now() + CODE_TTL_MS,
        });
        const dest = new URL(redirectUri);
        dest.searchParams.set("code", code);
        if (clientState) dest.searchParams.set("state", clientState);
        dest.searchParams.set("iss", publicUrl(c.env));
        return c.redirect(dest.toString(), 302);
      }
    }

    // Otherwise redirect through Google Sign-In (`openid email` ONLY — never burns Health API cap!)
    const state = randomToken(24);
    const verifier = randomToken(32);
    await db.insert(oauthPending).values({
      state,
      kind: "mcp_authorize",
      userId: null,
      clientId,
      redirectUri,
      codeChallenge,
      clientState,
      googleVerifier: verifier,
      expiresAt: Date.now() + PENDING_TTL_MS,
    });

    const googleUrl = await buildGoogleAuthUrl({
      env: c.env,
      callbackPath: "/auth/google/callback",
      state,
      codeVerifier: verifier,
      scopes: GOOGLE_IDENTITY_SCOPES,
      offline: false,
    });
    return c.redirect(googleUrl, 302);
  });

  // Token Endpoint (authorization_code & refresh_token)
  app.post("/token", async (c) => {
    const contentType = c.req.header("content-type") ?? "";
    const params = contentType.includes("application/json")
      ? new URLSearchParams(
          Object.entries((await c.req.json().catch(() => ({}))) as Record<string, unknown>).map(
            ([k, v]) => [k, String(v ?? "")],
          ),
        )
      : new URLSearchParams(await c.req.text());

    const grantType = params.get("grant_type");
    const db = getDb(c.env.DB);
    const now = Date.now();

    if (grantType === "authorization_code") {
      const code = params.get("code");
      const verifier = params.get("code_verifier");
      const clientId = params.get("client_id");
      const redirectUri = params.get("redirect_uri");
      if (!code || !verifier || !clientId || !redirectUri) {
        return c.json({ error: "invalid_request" }, 400);
      }
      const codeHash = await sha256Hex(code);
      const row = await db.select().from(oauthCodes).where(eq(oauthCodes.codeHash, codeHash)).get();
      if (row) {
        await db.delete(oauthCodes).where(eq(oauthCodes.codeHash, codeHash));
      }
      if (
        !row ||
        row.expiresAt <= now ||
        row.clientId !== clientId ||
        row.redirectUri !== redirectUri
      ) {
        return c.json({ error: "invalid_grant" }, 400);
      }
      const computed = await pkceS256(verifier);
      if (!constantTimeEqual(computed, row.codeChallenge)) {
        return c.json({ error: "invalid_grant" }, 400);
      }

      const client = await db
        .select()
        .from(oauthClients)
        .where(eq(oauthClients.clientId, clientId))
        .get();
      return issueTokenPair(c, row.userId, clientId, client?.clientName ?? null);
    }

    if (grantType === "refresh_token") {
      const refreshToken = params.get("refresh_token");
      if (!refreshToken) return c.json({ error: "invalid_request" }, 400);
      const hash = await sha256Hex(refreshToken);
      const row = await db
        .select()
        .from(oauthTokens)
        .where(eq(oauthTokens.tokenHash, hash))
        .get();
      if (row) {
        await db.delete(oauthTokens).where(eq(oauthTokens.tokenHash, hash));
      }
      if (!row || row.kind !== "refresh" || row.expiresAt <= now) {
        return c.json({ error: "invalid_grant" }, 400);
      }
      const user = await db.select().from(users).where(eq(users.id, row.userId)).get();
      if (!user || user.status !== "active") {
        return c.json({ error: "invalid_grant" }, 400);
      }
      return issueTokenPair(c, row.userId, row.clientId, row.clientName);
    }

    return c.json({ error: "unsupported_grant_type" }, 400);
  });

  // Token Revocation (RFC 7009)
  app.post("/revoke", async (c) => {
    const params = new URLSearchParams(await c.req.text());
    const token = params.get("token");
    if (token) {
      const hash = await sha256Hex(token);
      await getDb(c.env.DB).delete(oauthTokens).where(eq(oauthTokens.tokenHash, hash));
    }
    return c.body(null, 200);
  });
}

async function issueTokenPair(
  c: Context<{ Bindings: AppEnv }>,
  userId: string,
  clientId: string,
  clientName: string | null,
) {
  const accessToken = randomToken(32);
  const refreshToken = randomToken(32);
  const now = Date.now();
  const db = getDb(c.env.DB);

  await db.insert(oauthTokens).values([
    {
      tokenHash: await sha256Hex(accessToken),
      kind: "access",
      userId,
      clientId,
      clientName,
      expiresAt: now + ACCESS_TTL_MS,
      createdAt: now,
    },
    {
      tokenHash: await sha256Hex(refreshToken),
      kind: "refresh",
      userId,
      clientId,
      clientName,
      expiresAt: now + REFRESH_TTL_MS,
      createdAt: now,
    },
  ]);

  return c.json(
    {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: Math.floor(ACCESS_TTL_MS / 1000),
      refresh_token: refreshToken,
      scope: "health.read",
    },
    200,
    { "cache-control": "no-store" },
  );
}
