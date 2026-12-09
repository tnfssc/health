import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { conditions: ["mcp-google-health-source"] },
  ssr: { resolve: { conditions: ["mcp-google-health-source"] } },
  test: { include: ["src/**/*.test.ts"], testTimeout: 30_000 },
});
