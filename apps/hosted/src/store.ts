import { randomUUID } from "node:crypto";
import { z } from "zod";
import { millis, rows, type Db } from "./db.ts";

const userRow = z.object({
  id: z.string(),
  email: z.string(),
  scopes: z.string(),
  refresh_token_enc: z.string(),
  access_token_enc: z.string().nullable(),
  access_expires_at: millis.nullable(),
});
export type User = z.infer<typeof userRow>;

const clientRow = z.object({
  client_id: z.string(),
  client_name: z.string().nullable(),
  redirect_uris: z.string().transform((text) => z.array(z.string()).parse(JSON.parse(text))),
});
export type Client = z.infer<typeof clientRow>;

const pendingRow = z.object({
  kind: z.enum(["connect", "delete"]),
  client_id: z.string().nullable(),
  redirect_uri: z.string().nullable(),
  code_challenge: z.string().nullable(),
  client_state: z.string().nullable(),
  google_verifier: z.string(),
  expires_at: millis,
});
export type Pending = z.infer<typeof pendingRow>;

const codeRow = z.object({
  user_id: z.string(),
  client_id: z.string(),
  redirect_uri: z.string(),
  code_challenge: z.string(),
  expires_at: millis,
});

const tokenRow = z.object({ user_id: z.string(), client_id: z.string(), expires_at: millis });
export type TokenKind = "access" | "refresh";

export function createStore(db: Db, now: () => number) {
  return {
    async upsertUser(user: {
      sub: string;
      email: string;
      scopes: string;
      refreshTokenEnc: string;
    }) {
      const [row] = await rows(
        db,
        z.object({ id: z.string() }),
        `INSERT INTO users (id, google_sub, email, scopes, refresh_token_enc, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $6)
         ON CONFLICT (google_sub) DO UPDATE SET email = $3, scopes = $4, refresh_token_enc = $5,
           access_token_enc = NULL, access_expires_at = NULL, updated_at = $6
         RETURNING id`,
        [randomUUID(), user.sub, user.email, user.scopes, user.refreshTokenEnc, now()],
      );
      if (!row) throw new Error("User upsert returned nothing.");
      return row.id;
    },

    async findUserBySub(sub: string): Promise<string | undefined> {
      const [row] = await rows(
        db,
        z.object({ id: z.string() }),
        `SELECT id FROM users WHERE google_sub = $1`,
        [sub],
      );
      return row?.id;
    },

    async getUser(id: string): Promise<User | undefined> {
      const [row] = await rows(db, userRow, `SELECT * FROM users WHERE id = $1`, [id]);
      return row;
    },

    async setAccessToken(id: string, accessTokenEnc: string, expiresAt: number) {
      await db.query(
        `UPDATE users SET access_token_enc = $2, access_expires_at = $3, updated_at = $4 WHERE id = $1`,
        [id, accessTokenEnc, expiresAt, now()],
      );
    },

    async deleteUser(id: string) {
      await db.query(`DELETE FROM users WHERE id = $1`, [id]);
    },

    async registerClient(name: string | undefined, redirectUris: string[]): Promise<string> {
      const clientId = randomUUID();
      await db.query(
        `INSERT INTO clients (client_id, client_name, redirect_uris, created_at) VALUES ($1, $2, $3, $4)`,
        [clientId, name ?? null, JSON.stringify(redirectUris), now()],
      );
      return clientId;
    },

    async getClient(clientId: string): Promise<Client | undefined> {
      const [row] = await rows(db, clientRow, `SELECT * FROM clients WHERE client_id = $1`, [
        clientId,
      ]);
      return row;
    },

    async putPending(stateHash: string, pending: Pending) {
      await db.query(`DELETE FROM pending_authorizations WHERE expires_at < $1`, [now()]);
      await db.query(
        `INSERT INTO pending_authorizations
           (state_hash, kind, client_id, redirect_uri, code_challenge, client_state, google_verifier, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          stateHash,
          pending.kind,
          pending.client_id,
          pending.redirect_uri,
          pending.code_challenge,
          pending.client_state,
          pending.google_verifier,
          pending.expires_at,
        ],
      );
    },

    /** Single use: the row is gone after this, whether or not it had expired. */
    async takePending(stateHash: string): Promise<Pending | undefined> {
      const [row] = await rows(
        db,
        pendingRow,
        `DELETE FROM pending_authorizations WHERE state_hash = $1 RETURNING *`,
        [stateHash],
      );
      return row && row.expires_at > now() ? row : undefined;
    },

    async putCode(codeHash: string, code: z.output<typeof codeRow>) {
      await db.query(`DELETE FROM auth_codes WHERE expires_at < $1`, [now()]);
      await db.query(
        `INSERT INTO auth_codes (code_hash, user_id, client_id, redirect_uri, code_challenge, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          codeHash,
          code.user_id,
          code.client_id,
          code.redirect_uri,
          code.code_challenge,
          code.expires_at,
        ],
      );
    },

    async takeCode(codeHash: string) {
      const [row] = await rows(
        db,
        codeRow,
        `DELETE FROM auth_codes WHERE code_hash = $1 RETURNING *`,
        [codeHash],
      );
      return row && row.expires_at > now() ? row : undefined;
    },

    async putToken(
      tokenHash: string,
      kind: TokenKind,
      userId: string,
      clientId: string,
      expiresAt: number,
    ) {
      await db.query(
        `INSERT INTO tokens (token_hash, kind, user_id, client_id, expires_at) VALUES ($1, $2, $3, $4, $5)`,
        [tokenHash, kind, userId, clientId, expiresAt],
      );
    },

    async getToken(tokenHash: string, kind: TokenKind) {
      const [row] = await rows(
        db,
        tokenRow,
        `SELECT user_id, client_id, expires_at FROM tokens WHERE token_hash = $1 AND kind = $2`,
        [tokenHash, kind],
      );
      return row && row.expires_at > now() ? row : undefined;
    },

    async takeToken(tokenHash: string, kind: TokenKind) {
      const [row] = await rows(
        db,
        tokenRow,
        `DELETE FROM tokens WHERE token_hash = $1 AND kind = $2 RETURNING user_id, client_id, expires_at`,
        [tokenHash, kind],
      );
      return row && row.expires_at > now() ? row : undefined;
    },

    async deleteToken(tokenHash: string) {
      await db.query(`DELETE FROM tokens WHERE token_hash = $1`, [tokenHash]);
    },

    async purgeExpiredTokens() {
      await db.query(`DELETE FROM tokens WHERE expires_at < $1`, [now()]);
    },

    async putTicket(ticketHash: string, userId: string, expiresAt: number) {
      await db.query(
        `INSERT INTO deletion_tickets (ticket_hash, user_id, expires_at) VALUES ($1, $2, $3)`,
        [ticketHash, userId, expiresAt],
      );
    },

    async takeTicket(ticketHash: string): Promise<string | undefined> {
      const [row] = await rows(
        db,
        z.object({ user_id: z.string(), expires_at: millis }),
        `DELETE FROM deletion_tickets WHERE ticket_hash = $1 RETURNING user_id, expires_at`,
        [ticketHash],
      );
      return row && row.expires_at > now() ? row.user_id : undefined;
    },
  };
}
export type Store = ReturnType<typeof createStore>;
