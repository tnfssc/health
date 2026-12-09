import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig({
  accountId: "bc66793c4fd9901eac93dafe66f49d80",
  worker: {
    name: "health",
    entrypoint: "./src/server/index.ts",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
    domains: ["health.sharath.page"],
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: [
        "/api/*",
        "/auth/*",
        "/oauth/*",
        "/sources/*",
        "/mcp",
        "/.well-known/*",
        "/authorize",
        "/token",
        "/register",
        "/revoke",
      ],
    },
    env: {
      DB: bindings.d1({
        id: "aef7811f-4033-4972-a707-675cff5b4ca9",
        name: "health-db",
      }),
      PUBLIC_URL: bindings.text("https://health.sharath.page"),
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      TOKEN_ENCRYPTION_KEY: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
    },
    triggers: [triggers.scheduled({ schedule: "*/30 * * * *" })],
  },
});
