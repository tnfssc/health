import {
  buildOAuthProtectedResourceMetadata,
  createMcpHandler,
  getOAuthProtectedResourceMetadataUrl,
  OAuthError,
  OAuthErrorCode,
  oauthMetadataResponse,
  requireBearerAuth,
  type AuthMetadataOptions,
} from "@modelcontextprotocol/server";
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import type { Config } from "./config.ts";
import { hash, pkceChallenge, randomToken, verifyPkce, encrypt, decrypt } from "./crypto.ts";
import { migrate, type Db } from "./db.ts";
import { exchangeCode, googleAuthUrl, identity, revokeToken, type GoogleClient } from "./google.ts";
import { serverForUser } from "./mcp.ts";
import { deleteConfirmPage, homePage, htmlResponse, invitePage, messagePage } from "./pages.ts";
import { createStore, type Pending, type Store } from "./store.ts";

const accessTtl = 60 * 60 * 1000;
const refreshTtl = 30 * 24 * 60 * 60 * 1000;
const codeTtl = 5 * 60 * 1000;
const pendingTtl = 10 * 60 * 1000;
const tokenScope = "health.read";

export type AppDeps = {
  config: Config;
  /** Called once, on first use, so a cold start that serves only static pages skips the database. */
  connect: () => Promise<Db>;
  version: string;
  fetch?: typeof fetch;
  now?: () => number;
};

/** https anywhere; http only on loopback (RFC 8252); app schemes such as cursor:// for native clients. */
function validRedirectUri(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.hash) return false;
  if (url.protocol === "https:") return true;
  if (url.protocol === "http:") return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  return ![
    "javascript:",
    "data:",
    "file:",
    "blob:",
    "vbscript:",
    "about:",
    "ftp:",
    "ws:",
    "wss:",
  ].includes(url.protocol);
}

function redirectWith(uri: string, params: Record<string, string | null | undefined>): Response {
  const url = new URL(uri);
  for (const [key, value] of Object.entries(params)) if (value) url.searchParams.set(key, value);
  return new Response(null, {
    status: 302,
    headers: { location: url.toString(), "cache-control": "no-store" },
  });
}

function oauthError(error: string, description: string, status = 400): Response {
  return Response.json(
    { error, error_description: description },
    { status, headers: { "cache-control": "no-store" } },
  );
}

const registration = z.object({
  redirect_uris: z.array(z.string()).min(1).max(10),
  client_name: z.string().max(200).optional(),
  token_endpoint_auth_method: z.string().optional(),
});

const authorizeParams = z.object({
  client_id: z.string().min(1),
  redirect_uri: z.string().min(1),
  response_type: z.string(),
  code_challenge: z
    .string()
    .regex(/^[A-Za-z0-9_-]{43}$/)
    .optional(),
  code_challenge_method: z.string().optional(),
  state: z.string().max(1024).optional(),
  resource: z.string().optional(),
  invite: z.string().optional(),
});

export function createApp(deps: AppDeps) {
  const { config, version } = deps;
  const now = deps.now ?? Date.now;
  const fetchImpl = deps.fetch ?? fetch;
  const google: GoogleClient = { ...config.google, fetch: fetchImpl };
  const googleRedirect = `${config.publicUrl}/oauth/google/callback`;
  const resourceUrl = new URL(config.resource);
  const resourceMetadataUrl = getOAuthProtectedResourceMetadataUrl(resourceUrl);

  let ready: Promise<Store> | undefined;
  const store = (): Promise<Store> => {
    ready ??= deps
      .connect()
      .then(async (db) => {
        await migrate(db);
        return createStore(db, now);
      })
      .catch((error: unknown) => {
        ready = undefined;
        throw error;
      });
    return ready;
  };

  const metadataOptions: AuthMetadataOptions = {
    oauthMetadata: {
      issuer: config.publicUrl,
      authorization_endpoint: `${config.publicUrl}/authorize`,
      token_endpoint: `${config.publicUrl}/token`,
      registration_endpoint: `${config.publicUrl}/register`,
      revocation_endpoint: `${config.publicUrl}/revoke`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      revocation_endpoint_auth_methods_supported: ["none"],
      scopes_supported: [tokenScope],
    },
    resourceServerUrl: resourceUrl,
    scopesSupported: [tokenScope],
    resourceName: "Google Health MCP",
    serviceDocumentationUrl: new URL(config.publicUrl),
    dangerouslyAllowInsecureIssuerUrl: config.publicUrl.startsWith("http://localhost"),
  };

  const gate = requireBearerAuth({
    resourceMetadataUrl,
    verifier: {
      async verifyAccessToken(token) {
        const row = await (await store()).getToken(hash(token), "access");
        if (!row)
          throw new OAuthError(OAuthErrorCode.InvalidToken, "Invalid or expired access token.");
        return {
          token,
          clientId: row.client_id,
          scopes: [tokenScope],
          expiresAt: Math.floor(row.expires_at / 1000),
          resource: resourceUrl,
          extra: { userId: row.user_id },
        };
      },
    },
  });

  const mcp = createMcpHandler(async (ctx) => {
    const userId = z.string().parse(ctx.authInfo?.extra?.["userId"]);
    return serverForUser(userId, version, { store: await store(), config, google, now });
  });

  async function issueTokens(s: Store, userId: string, clientId: string) {
    const access = randomToken();
    const refresh = randomToken();
    await s.purgeExpiredTokens();
    await s.putToken(hash(access), "access", userId, clientId, now() + accessTtl);
    await s.putToken(hash(refresh), "refresh", userId, clientId, now() + refreshTtl);
    return Response.json(
      {
        access_token: access,
        token_type: "Bearer",
        expires_in: accessTtl / 1000,
        refresh_token: refresh,
        scope: tokenScope,
      },
      { headers: { "cache-control": "no-store", pragma: "no-cache" } },
    );
  }

  async function startGoogle(
    s: Store,
    pending: Omit<Pending, "google_verifier" | "expires_at">,
    health: boolean,
  ) {
    const state = randomToken();
    const verifier = randomToken();
    await s.putPending(hash(state), {
      ...pending,
      google_verifier: verifier,
      expires_at: now() + pendingTtl,
    });
    const location = googleAuthUrl(google, {
      redirectUri: googleRedirect,
      state,
      codeChallenge: pkceChallenge(verifier),
      health,
    });
    return new Response(null, { status: 302, headers: { location, "cache-control": "no-store" } });
  }

  const app = new Hono();
  app.onError((error, c) => {
    console.error(`${c.req.method} ${new URL(c.req.url).pathname} failed: ${error.name}`);
    return c.json({ error: "server_error" }, 500);
  });

  app.use(
    "*",
    cors({
      origin: "*",
      allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
      exposeHeaders: ["WWW-Authenticate", "Mcp-Session-Id", "Mcp-Protocol-Version"],
      maxAge: 86_400,
    }),
  );

  app.get("/", () => htmlResponse(homePage(config.resource)));

  app.get("/.well-known/oauth-protected-resource", (c) =>
    c.json(buildOAuthProtectedResourceMetadata(metadataOptions)),
  );
  app.all(
    "/.well-known/*",
    (c) => oauthMetadataResponse(c.req.raw, metadataOptions) ?? c.notFound(),
  );

  app.post("/register", async (c) => {
    let body: z.infer<typeof registration>;
    try {
      body = registration.parse(await c.req.json());
    } catch {
      return oauthError("invalid_client_metadata", "redirect_uris is required.");
    }
    if (body.token_endpoint_auth_method && body.token_endpoint_auth_method !== "none")
      return oauthError(
        "invalid_client_metadata",
        "Only public clients (token_endpoint_auth_method none).",
      );
    if (!body.redirect_uris.every(validRedirectUri))
      return oauthError(
        "invalid_redirect_uri",
        "Redirect URIs must be https, loopback http, or an app scheme.",
      );
    const clientId = await (await store()).registerClient(body.client_name, body.redirect_uris);
    return c.json(
      {
        client_id: clientId,
        client_id_issued_at: Math.floor(now() / 1000),
        client_name: body.client_name,
        redirect_uris: body.redirect_uris,
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      },
      201,
    );
  });

  app.get("/authorize", async (c) => {
    const query = new URL(c.req.url).searchParams;
    const parsed = authorizeParams.safeParse(Object.fromEntries(query));
    if (!parsed.success)
      return messagePage("Sign-in failed", "The sign-in request is missing parameters.");
    const p = parsed.data;
    const s = await store();
    const client = await s.getClient(p.client_id);
    // Until the client and redirect URI check out, errors must not redirect anywhere.
    if (!client)
      return messagePage(
        "Sign-in failed",
        "Unknown client. Remove and re-add the server in your MCP client.",
      );
    if (!client.redirect_uris.includes(p.redirect_uri))
      return messagePage("Sign-in failed", "The redirect URI is not registered for this client.");
    const fail = (error: string, description: string) =>
      redirectWith(p.redirect_uri, {
        error,
        error_description: description,
        state: p.state,
        iss: config.publicUrl,
      });
    if (p.response_type !== "code")
      return fail("unsupported_response_type", "Only code is supported.");
    if (!p.code_challenge || p.code_challenge_method !== "S256")
      return fail("invalid_request", "PKCE with S256 is required.");
    if (
      p.resource &&
      ![config.resource, config.publicUrl, `${config.publicUrl}/`].includes(p.resource)
    )
      return fail("invalid_target", "Unknown resource.");
    if (config.inviteCodes.length > 0 && !config.inviteCodes.includes(p.invite ?? ""))
      return invitePage(query, p.invite !== undefined);
    return startGoogle(
      s,
      {
        kind: "connect",
        client_id: client.client_id,
        redirect_uri: p.redirect_uri,
        code_challenge: p.code_challenge,
        client_state: p.state ?? null,
      },
      true,
    );
  });

  app.get("/oauth/google/callback", async (c) => {
    const state = c.req.query("state");
    const s = await store();
    const pending = state ? await s.takePending(hash(state)) : undefined;
    if (!pending)
      return messagePage(
        "Sign-in expired",
        "This sign-in link expired or was already used. Start again from your MCP client.",
      );
    const backToClient = (params: Record<string, string>) =>
      redirectWith(z.string().parse(pending.redirect_uri), {
        ...params,
        state: pending.client_state,
        iss: config.publicUrl,
      });
    const code = c.req.query("code");
    if (!code) {
      return pending.kind === "connect"
        ? backToClient({
            error: "access_denied",
            error_description: "Google sign-in was cancelled.",
          })
        : messagePage("Cancelled", "Google sign-in was cancelled. Nothing was deleted.");
    }
    const tokens = await exchangeCode(google, code, pending.google_verifier, googleRedirect);
    const who = identity(tokens);

    if (pending.kind === "delete") {
      const userId = await s.findUserBySub(who.sub);
      if (!userId)
        return messagePage(
          "No account",
          `There is no account for ${who.email}. Nothing to delete.`,
          404,
        );
      const ticket = randomToken();
      await s.putTicket(hash(ticket), userId, now() + pendingTtl);
      return deleteConfirmPage(who.email, ticket);
    }

    if (!tokens.refresh_token)
      return backToClient({
        error: "server_error",
        error_description: "Google did not grant offline access.",
      });
    const userId = await s.upsertUser({
      sub: who.sub,
      email: who.email,
      scopes: tokens.scope ?? "",
      refreshTokenEnc: encrypt(tokens.refresh_token, config.encryptionKey),
    });
    await s.setAccessToken(
      userId,
      encrypt(tokens.access_token, config.encryptionKey),
      now() + tokens.expires_in * 1000,
    );
    const authCode = randomToken();
    await s.putCode(hash(authCode), {
      user_id: userId,
      client_id: z.string().parse(pending.client_id),
      redirect_uri: z.string().parse(pending.redirect_uri),
      code_challenge: z.string().parse(pending.code_challenge),
      expires_at: now() + codeTtl,
    });
    return backToClient({ code: authCode });
  });

  app.post("/token", async (c) => {
    const form = await formOrJson(c);
    const s = await store();
    const clientId = form.get("client_id");
    if (!clientId || !(await s.getClient(clientId)))
      return oauthError("invalid_client", "Unknown client.", 401);
    const grant = form.get("grant_type");
    if (grant === "authorization_code") {
      const code = await s.takeCode(hash(form.get("code") ?? ""));
      if (
        !code ||
        code.client_id !== clientId ||
        code.redirect_uri !== form.get("redirect_uri") ||
        !verifyPkce(form.get("code_verifier") ?? "", code.code_challenge)
      )
        return oauthError("invalid_grant", "Invalid or expired authorization code.");
      return issueTokens(s, code.user_id, clientId);
    }
    if (grant === "refresh_token") {
      // Rotation: each refresh token works once.
      const row = await s.takeToken(hash(form.get("refresh_token") ?? ""), "refresh");
      if (!row || row.client_id !== clientId)
        return oauthError("invalid_grant", "Invalid or expired refresh token.");
      return issueTokens(s, row.user_id, clientId);
    }
    return oauthError("unsupported_grant_type", "Use authorization_code or refresh_token.");
  });

  app.post("/revoke", async (c) => {
    const token = (await formOrJson(c)).get("token");
    if (token) await (await store()).deleteToken(hash(token));
    return c.body(null, 200);
  });

  app.all("/mcp", async (c) => {
    const auth = await gate(c.req.raw);
    if (auth instanceof Response) return auth;
    return mcp.fetch(c.req.raw, { authInfo: auth });
  });

  app.get("/account/delete", async () =>
    startGoogle(
      await store(),
      {
        kind: "delete",
        client_id: null,
        redirect_uri: null,
        code_challenge: null,
        client_state: null,
      },
      false,
    ),
  );

  app.post("/account/delete", async (c) => {
    const ticket = (await formOrJson(c)).get("ticket");
    const s = await store();
    const userId = ticket ? await s.takeTicket(hash(ticket)) : undefined;
    if (!userId)
      return messagePage(
        "Link expired",
        "This deletion link expired. Start again from the home page.",
      );
    const user = await s.getUser(userId);
    if (user) await revokeToken(google, decrypt(user.refresh_token_enc, config.encryptionKey));
    await s.deleteUser(userId);
    return messagePage("Account deleted", "Your account and Google access are gone.", 200);
  });

  return app;
}

async function formOrJson(c: Context): Promise<URLSearchParams> {
  const type = c.req.header("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = z
      .record(z.string(), z.unknown())
      .catch({})
      .parse(await c.req.json().catch(() => ({})));
    return new URLSearchParams(
      Object.entries(body).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  }
  return new URLSearchParams(await c.req.text());
}
