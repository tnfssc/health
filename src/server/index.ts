import { Hono } from "hono";
import { cors } from "hono/cors";
import { registerOAuthRoutes } from "./auth/oauth-server.ts";
import type { AppEnv } from "./env.ts";
import { handleMcpRequest } from "./mcp/handler.ts";
import { registerAuthAndApiRoutes } from "./routes/api.ts";
import { registerIngestRoutes } from "./routes/ingest.ts";
import { syncAllActiveUsersCron } from "./sync/engine.ts";

const app = new Hono<{ Bindings: AppEnv }>();

// CORS for MCP + OAuth discovery endpoints (Claude, ChatGPT, browser MCP inspectors)
app.use(
  "/mcp",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type", "Mcp-Session-Id", "Mcp-Protocol-Version"],
    exposeHeaders: ["WWW-Authenticate", "Mcp-Session-Id", "Mcp-Protocol-Version"],
  }),
);
app.use("/.well-known/*", cors({ origin: "*" }));
app.use("/register", cors({ origin: "*" }));
app.use("/token", cors({ origin: "*" }));
app.use("/revoke", cors({ origin: "*" }));

app.onError((err, c) => {
  console.error("Unhandled error:", err.message);
  return c.json({ error: "internal_error", message: err.message }, 500);
});

app.get("/api/health", (c) => c.json({ ok: true, service: "health" }));

registerOAuthRoutes(app);
registerIngestRoutes(app);
registerAuthAndApiRoutes(app);

app.all("/mcp", handleMcpRequest);

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: AppEnv, ctx: ExecutionContext) {
    ctx.waitUntil(syncAllActiveUsersCron(env));
  },
} satisfies ExportedHandler<AppEnv>;
