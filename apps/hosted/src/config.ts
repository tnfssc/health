import { z } from "zod";

const envSchema = z.object({
  PUBLIC_URL: z.url().transform((url) => url.replace(/\/+$/, "")),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  TOKEN_ENCRYPTION_KEY: z
    .string()
    .refine((key) => Buffer.from(key, "base64").length === 32, "must be 32 bytes in base64"),
  DATABASE_URL: z.string().optional(),
  INVITE_CODES: z.string().optional(),
  GOOGLE_HEALTH_API_BASE_URL: z.url().optional(),
  GOOGLE_HEALTH_TOKEN_URL: z.url().optional(),
});

export type Config = {
  publicUrl: string;
  /** The MCP endpoint, and the OAuth resource our access tokens are bound to. */
  resource: string;
  google: { clientId: string; clientSecret: string; tokenUrl: string };
  encryptionKey: Buffer;
  databaseUrl: string | undefined;
  /** Empty means anyone with the URL can sign up. */
  inviteCodes: string[];
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid or missing environment variables: ${fields}.`);
  }
  const e = parsed.data;
  return {
    publicUrl: e.PUBLIC_URL,
    resource: `${e.PUBLIC_URL}/mcp`,
    google: {
      clientId: e.GOOGLE_CLIENT_ID,
      clientSecret: e.GOOGLE_CLIENT_SECRET,
      tokenUrl: e.GOOGLE_HEALTH_TOKEN_URL ?? "https://oauth2.googleapis.com/token",
    },
    encryptionKey: Buffer.from(e.TOKEN_ENCRYPTION_KEY, "base64"),
    databaseUrl: e.DATABASE_URL,
    inviteCodes: (e.INVITE_CODES ?? "")
      .split(",")
      .map((code) => code.trim())
      .filter(Boolean),
  };
}
