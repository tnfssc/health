import { z } from "zod";

/** The one database call the app makes. Postgres in production, PGlite in tests and local dev. */
export type Param = string | number | null;
export type Db = { query: (text: string, params?: Param[]) => Promise<unknown[]> };

export async function rows<T>(
  db: Db,
  schema: z.ZodType<T>,
  text: string,
  params: Param[] = [],
): Promise<T[]> {
  return z.array(schema).parse(await db.query(text, params));
}

/** Epoch milliseconds; drivers return int8 as a string, bigint, or number. */
export const millis = z.union([z.string(), z.number(), z.bigint()]).transform(Number);

// Every secret column holds either a SHA-256 hash (codes and tokens we issue) or AES-GCM
// ciphertext (Google tokens). Deleting a user cascades to everything they own.
const schema = `
CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  google_sub text NOT NULL UNIQUE,
  email text NOT NULL,
  scopes text NOT NULL,
  refresh_token_enc text NOT NULL,
  access_token_enc text,
  access_expires_at bigint,
  created_at bigint NOT NULL,
  updated_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS clients (
  client_id text PRIMARY KEY,
  client_name text,
  redirect_uris text NOT NULL,
  created_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS pending_authorizations (
  state_hash text PRIMARY KEY,
  kind text NOT NULL,
  client_id text,
  redirect_uri text,
  code_challenge text,
  client_state text,
  google_verifier text NOT NULL,
  expires_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_codes (
  code_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  redirect_uri text NOT NULL,
  code_challenge text NOT NULL,
  expires_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS tokens (
  token_hash text PRIMARY KEY,
  kind text NOT NULL,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  expires_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS tokens_user ON tokens(user_id);
CREATE TABLE IF NOT EXISTS deletion_tickets (
  ticket_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at bigint NOT NULL
);
`;

export async function migrate(db: Db): Promise<void> {
  for (const statement of schema.split(";").map((s) => s.trim()))
    if (statement) await db.query(statement);
}

export async function connectPostgres(url: string): Promise<Db> {
  const { default: postgres } = await import("postgres");
  // Serverless: few connections per instance; Neon and Supabase poolers sit in front.
  const sql = postgres(url, { max: 3, idle_timeout: 20, prepare: false });
  return { query: async (text, params = []) => [...(await sql.unsafe(text, params))] };
}

export async function connectPglite(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = new PGlite(dataDir);
  return { query: async (text, params = []) => (await pg.query(text, params)).rows };
}
