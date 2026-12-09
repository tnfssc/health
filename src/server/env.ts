export type AppEnv = {
  DB: D1Database;
  PUBLIC_URL: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  TOKEN_ENCRYPTION_KEY: string;
  SESSION_SECRET: string;
};

export function publicUrl(env: AppEnv): string {
  return env.PUBLIC_URL.replace(/\/+$/, "");
}

export function mcpResourceUrl(env: AppEnv): string {
  return `${publicUrl(env)}/mcp`;
}
