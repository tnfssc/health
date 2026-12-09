// Drives the hosted app end to end: MCP client registration, the OAuth dance through a fake
// Google, MCP tool calls with the issued token, refresh rotation, revocation, and deletion.
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./create-app.ts";
import type { Config } from "./config.ts";
import { decrypt, pkceChallenge, randomToken } from "./crypto.ts";
import { connectPglite, type Db } from "./db.ts";

const publicUrl = "http://localhost:8787";
const redirectUri = "http://127.0.0.1:33418/callback";
const key = Buffer.alloc(32, 7);

function config(overrides: Partial<Config> = {}): Config {
  return {
    publicUrl,
    resource: `${publicUrl}/mcp`,
    google: { clientId: "gid", clientSecret: "gsecret", tokenUrl: "https://oauth.test/token" },
    encryptionKey: key,
    databaseUrl: undefined,
    inviteCodes: [],
    ...overrides,
  };
}

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
function idToken(sub: string, email: string): string {
  return `${part({ alg: "none" })}.${part({ sub, email })}.sig`;
}

type Fake = {
  grantRevoked: boolean;
  refreshes: number;
  revoked: string[];
  apiCalls: { url: string; auth: string | null }[];
  user: { sub: string; email: string };
};

function fakeGoogle(fake: Fake): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.origin === "https://oauth.test") {
      const form = new URLSearchParams(await request.text());
      expect(form.get("client_secret")).toBe("gsecret");
      if (form.get("grant_type") === "authorization_code") {
        expect(form.get("code")).toBe("google-code");
        expect(form.get("code_verifier")).toBeTruthy();
        return Response.json({
          access_token: "google-access-1",
          expires_in: 3600,
          refresh_token: "google-refresh",
          scope: "openid email https://www.googleapis.com/auth/googlehealth.sleep.readonly",
          id_token: idToken(fake.user.sub, fake.user.email),
        });
      }
      if (fake.grantRevoked) return Response.json({ error: "invalid_grant" }, { status: 400 });
      fake.refreshes += 1;
      expect(form.get("refresh_token")).toBe("google-refresh");
      return Response.json({ access_token: `google-access-r${fake.refreshes}`, expires_in: 3600 });
    }
    if (url.href === "https://oauth2.googleapis.com/revoke") {
      fake.revoked.push(new URLSearchParams(await request.text()).get("token") ?? "");
      return new Response(null, { status: 200 });
    }
    if (url.origin === "https://health.test") {
      fake.apiCalls.push({ url: url.pathname, auth: request.headers.get("authorization") });
      return Response.json({ name: "users/me/profile", age: 30 });
    }
    throw new Error(`Unexpected fetch ${url.href}`);
  };
}

let db: Db;
let clock: number;
let fake: Fake;

beforeAll(async () => {
  db = await connectPglite();
});
beforeEach(async () => {
  vi.stubEnv("GOOGLE_HEALTH_API_BASE_URL", "https://health.test");
  await db.query(
    "DROP TABLE IF EXISTS deletion_tickets, tokens, auth_codes, pending_authorizations, clients, users CASCADE",
  );
  // The SDK's bearer check compares expiry with the real clock, so start from it.
  clock = Date.now();
  fake = {
    grantRevoked: false,
    refreshes: 0,
    revoked: [],
    apiCalls: [],
    user: { sub: "google-sub-1", email: "ada@example.com" },
  };
});
afterEach(() => vi.unstubAllEnvs());

function makeApp(overrides: Partial<Config> = {}) {
  return createApp({
    config: config(overrides),
    connect: async () => db,
    version: "0.0.0-test",
    fetch: fakeGoogle(fake),
    now: () => clock,
  });
}
type App = ReturnType<typeof makeApp>;

const call = (app: App, path: string, init?: RequestInit) =>
  app.fetch(new Request(new URL(path, publicUrl), init));
const form = (body: Record<string, string>): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(body).toString(),
});

async function register(app: App, uris = [redirectUri]): Promise<string> {
  const response = await call(app, "/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: "Test client", redirect_uris: uris }),
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as { client_id: string }).client_id;
}

/** Runs /authorize → Google → callback and returns the redirect back to the MCP client. */
async function authorize(app: App, clientId: string, extra: Record<string, string> = {}) {
  const verifier = randomToken();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    code_challenge: pkceChallenge(verifier),
    code_challenge_method: "S256",
    state: "client-state",
    resource: `${publicUrl}/mcp`,
    ...extra,
  });
  const toGoogle = await call(app, `/authorize?${params.toString()}`);
  expect(toGoogle.status).toBe(302);
  const google = new URL(toGoogle.headers.get("location") ?? "");
  expect(google.origin).toBe("https://accounts.google.com");
  const callback = await call(
    app,
    `/oauth/google/callback?code=google-code&state=${google.searchParams.get("state")}`,
  );
  expect(callback.status).toBe(302);
  return { back: new URL(callback.headers.get("location") ?? ""), verifier, google };
}

async function signIn(app: App) {
  const clientId = await register(app);
  const { back, verifier } = await authorize(app, clientId);
  const response = await call(
    app,
    "/token",
    form({
      grant_type: "authorization_code",
      code: back.searchParams.get("code") ?? "",
      code_verifier: verifier,
      client_id: clientId,
      redirect_uri: redirectUri,
    }),
  );
  expect(response.status).toBe(200);
  const tokens = (await response.json()) as { access_token: string; refresh_token: string };
  return { clientId, ...tokens };
}

async function mcpClient(app: App, token: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${publicUrl}/mcp`), {
      fetch: async (input, init) => {
        const request = new Request(input, init);
        request.headers.set("authorization", `Bearer ${token}`);
        return await app.fetch(request);
      },
    }),
  );
  return client;
}

describe("discovery", () => {
  it("advertises the resource and authorization server", async () => {
    const app = makeApp();
    const prm = await (await call(app, "/.well-known/oauth-protected-resource/mcp")).json();
    expect(prm).toMatchObject({
      resource: `${publicUrl}/mcp`,
      authorization_servers: [publicUrl],
    });
    const as = await (await call(app, "/.well-known/oauth-authorization-server")).json();
    expect(as).toMatchObject({
      issuer: publicUrl,
      registration_endpoint: `${publicUrl}/register`,
      code_challenge_methods_supported: ["S256"],
    });
  });

  it("challenges an unauthenticated MCP request", async () => {
    const response = await call(makeApp(), "/mcp", { method: "POST", body: "{}" });
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain(
      `resource_metadata="${publicUrl}/.well-known/oauth-protected-resource/mcp"`,
    );
  });

  it("serves the home page without touching the database", async () => {
    const app = createApp({
      config: config(),
      connect: () => Promise.reject(new Error("no database")),
      version: "0",
    });
    const response = await call(app, "/");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain(`${publicUrl}/mcp`);
  });
});

describe("sign-in", () => {
  it("asks Google for read scopes only, with PKCE and offline access", async () => {
    const app = makeApp();
    const { google, back } = await authorize(app, await register(app));
    const scopes = google.searchParams.get("scope")?.split(" ") ?? [];
    expect(scopes).toContain("https://www.googleapis.com/auth/googlehealth.sleep.readonly");
    expect(scopes.some((scope) => scope.endsWith("writeonly"))).toBe(false);
    expect(google.searchParams.get("access_type")).toBe("offline");
    expect(google.searchParams.get("code_challenge_method")).toBe("S256");
    expect(google.searchParams.get("redirect_uri")).toBe(`${publicUrl}/oauth/google/callback`);
    expect(back.searchParams.get("state")).toBe("client-state");
    expect(back.searchParams.get("iss")).toBe(publicUrl);
  });

  it("stores the Google refresh token encrypted", async () => {
    await signIn(makeApp());
    const [user] = (await db.query("SELECT email, refresh_token_enc FROM users")) as {
      email: string;
      refresh_token_enc: string;
    }[];
    expect(user?.email).toBe("ada@example.com");
    expect(user?.refresh_token_enc).not.toContain("google-refresh");
    expect(decrypt(user?.refresh_token_enc ?? "", key)).toBe("google-refresh");
  });

  it("refuses codes that are reused, or sent with the wrong verifier", async () => {
    const app = makeApp();
    const clientId = await register(app);
    const { back, verifier } = await authorize(app, clientId);
    const exchange = (codeVerifier: string) =>
      call(
        app,
        "/token",
        form({
          grant_type: "authorization_code",
          code: back.searchParams.get("code") ?? "",
          code_verifier: codeVerifier,
          client_id: clientId,
          redirect_uri: redirectUri,
        }),
      );
    expect((await exchange("wrong")).status).toBe(400);
    // The failed attempt consumed the code.
    expect((await exchange(verifier)).status).toBe(400);
  });

  it("never redirects to an unregistered URI", async () => {
    const app = makeApp();
    const clientId = await register(app);
    const response = await call(
      app,
      `/authorize?client_id=${clientId}&redirect_uri=https://evil.test/cb&response_type=code&code_challenge=${pkceChallenge("x")}&code_challenge_method=S256`,
    );
    expect(response.status).toBe(400);
    expect(response.headers.get("location")).toBeNull();
  });

  it("rejects non-loopback http redirect URIs at registration", async () => {
    const response = await call(makeApp(), "/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ redirect_uris: ["http://evil.test/cb"] }),
    });
    expect(response.status).toBe(400);
  });

  it("requires PKCE", async () => {
    const app = makeApp();
    const clientId = await register(app);
    const response = await call(
      app,
      `/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&state=s`,
    );
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.searchParams.get("error")).toBe("invalid_request");
    expect(location.searchParams.get("state")).toBe("s");
  });

  it("gates sign-up behind an invite code when configured", async () => {
    const app = makeApp({ inviteCodes: ["friends-2026"] });
    const clientId = await register(app);
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      code_challenge: pkceChallenge("v"),
      code_challenge_method: "S256",
    });
    const invite = await call(app, `/authorize?${params.toString()}`);
    expect(invite.status).toBe(200);
    expect(await invite.text()).toContain('name="invite"');
    expect((await call(app, `/authorize?${params.toString()}&invite=nope`)).status).toBe(403);
    expect((await call(app, `/authorize?${params.toString()}&invite=friends-2026`)).status).toBe(
      302,
    );
  });
});

describe("MCP", () => {
  it("lists only read-only tools, without the file-saving option", async () => {
    const app = makeApp();
    const client = await mcpClient(app, (await signIn(app)).access_token);
    const { tools } = await client.listTools();
    const names = tools.map((tool) => tool.name);
    expect(names).toContain("list_data_points");
    expect(names).not.toContain("create_data_point");
    expect(names).not.toContain("update_profile");
    const tcx = tools.find((tool) => tool.name === "export_exercise_tcx");
    expect(Object.keys(tcx?.inputSchema.properties ?? {})).not.toContain("outputPath");
    await client.close();
  });

  it("calls Google with the user's token, and expires MCP tokens after an hour", async () => {
    const app = makeApp();
    const { access_token } = await signIn(app);
    const client = await mcpClient(app, access_token);
    const first = await client.callTool({ name: "get_profile", arguments: {} });
    expect(first.isError).toBeFalsy();
    expect(JSON.stringify(first.content)).toContain("users/me/profile");
    expect(fake.apiCalls.at(-1)?.auth).toBe("Bearer google-access-1");
    await client.close();

    clock += 3600_000;
    const expired = await call(app, "/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${access_token}` },
    });
    expect(expired.status).toBe(401);
  });

  it("refreshes the Google token behind a still-valid MCP token", async () => {
    const app = makeApp();
    const { access_token } = await signIn(app);
    await db.query("UPDATE users SET access_expires_at = $1", [clock + 30_000]);
    const client = await mcpClient(app, access_token);
    await client.callTool({ name: "get_profile", arguments: {} });
    expect(fake.refreshes).toBe(1);
    expect(fake.apiCalls.at(-1)?.auth).toBe("Bearer google-access-r1");
    await client.callTool({ name: "get_profile", arguments: {} });
    expect(fake.refreshes).toBe(1);
    await client.close();
  });

  it("deletes the user when Google says the grant is gone", async () => {
    const app = makeApp();
    const { access_token } = await signIn(app);
    await db.query("UPDATE users SET access_expires_at = $1", [clock]);
    fake.grantRevoked = true;
    const client = await mcpClient(app, access_token);
    const result = await client.callTool({ name: "get_profile", arguments: {} });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain("Reconnect");
    await client.close();
    expect(await db.query("SELECT id FROM users")).toHaveLength(0);
    const after = await call(app, "/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${access_token}` },
    });
    expect(after.status).toBe(401);
  });
});

describe("tokens", () => {
  it("rotates refresh tokens", async () => {
    const app = makeApp();
    const { clientId, refresh_token } = await signIn(app);
    const refresh = (token: string) =>
      call(
        app,
        "/token",
        form({ grant_type: "refresh_token", refresh_token: token, client_id: clientId }),
      );
    const next = await refresh(refresh_token);
    expect(next.status).toBe(200);
    const body = (await next.json()) as { access_token: string; refresh_token: string };
    expect((await refresh(refresh_token)).status).toBe(400);
    const client = await mcpClient(app, body.access_token);
    await client.listTools();
    await client.close();
  });

  it("revokes an access token", async () => {
    const app = makeApp();
    const { access_token } = await signIn(app);
    await call(app, "/revoke", form({ token: access_token }));
    const response = await call(app, "/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${access_token}` },
    });
    expect(response.status).toBe(401);
  });
});

describe("account deletion", () => {
  it("signs in with identity scopes only, then deletes and revokes", async () => {
    const app = makeApp();
    const { access_token } = await signIn(app);
    const start = await call(app, "/account/delete");
    const google = new URL(start.headers.get("location") ?? "");
    expect(google.searchParams.get("scope")).toBe("openid email");
    const confirm = await call(
      app,
      `/oauth/google/callback?code=google-code&state=${google.searchParams.get("state")}`,
    );
    const page = await confirm.text();
    expect(page).toContain("ada@example.com");
    const ticket = /name="ticket" value="([^"]+)"/.exec(page)?.[1] ?? "";
    const done = await call(app, "/account/delete", form({ ticket }));
    expect(done.status).toBe(200);
    expect(fake.revoked).toEqual(["google-refresh"]);
    expect(await db.query("SELECT id FROM users")).toHaveLength(0);
    expect(await db.query("SELECT token_hash FROM tokens")).toHaveLength(0);
    const after = await call(app, "/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${access_token}` },
    });
    expect(after.status).toBe(401);
    // The ticket is single-use.
    expect((await call(app, "/account/delete", form({ ticket }))).status).toBe(400);
  });
});
