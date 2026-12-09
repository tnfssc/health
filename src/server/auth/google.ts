import { z } from "zod";
import { decryptSecret, encryptSecret, pkceS256 } from "../crypto.ts";
import type { AppEnv } from "../env.ts";
import { publicUrl } from "../env.ts";

export const GOOGLE_IDENTITY_SCOPES = ["openid", "email", "profile"] as const;

export const GOOGLE_HEALTH_READ_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly",
  "https://www.googleapis.com/auth/googlehealth.ecg.readonly",
  "https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly",
  "https://www.googleapis.com/auth/googlehealth.irn.readonly",
  "https://www.googleapis.com/auth/googlehealth.location.readonly",
  "https://www.googleapis.com/auth/googlehealth.nutrition.readonly",
  "https://www.googleapis.com/auth/googlehealth.profile.readonly",
  "https://www.googleapis.com/auth/googlehealth.settings.readonly",
  "https://www.googleapis.com/auth/googlehealth.sleep.readonly",
] as const;

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
  refresh_token: z.string().min(1).optional(),
  id_token: z.string().min(1).optional(),
  scope: z.string().optional(),
});

const googleErrorSchema = z.object({
  error: z.string(),
  error_description: z.string().optional(),
});

export class GoogleGrantRevokedError extends Error {
  constructor() {
    super("Google access was revoked or expired.");
  }
}

export async function buildGoogleAuthUrl(params: {
  env: AppEnv;
  callbackPath: string;
  state: string;
  codeVerifier: string;
  scopes: readonly string[];
  offline?: boolean;
  loginHint?: string;
}): Promise<string> {
  const challenge = await pkceS256(params.codeVerifier);
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", params.env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", `${publicUrl(params.env)}${params.callbackPath}`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", params.scopes.join(" "));
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  if (params.offline) {
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent select_account");
  } else {
    url.searchParams.set("prompt", "select_account");
  }
  if (params.loginHint) {
    url.searchParams.set("login_hint", params.loginHint);
  }
  return url.toString();
}

export async function exchangeGoogleCode(params: {
  env: AppEnv;
  code: string;
  codeVerifier: string;
  callbackPath: string;
}) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: params.env.GOOGLE_CLIENT_ID,
      client_secret: params.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${publicUrl(params.env)}${params.callbackPath}`,
      code: params.code,
      code_verifier: params.codeVerifier,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = googleErrorSchema.safeParse(body);
    throw new Error(
      err.success ? `Google OAuth error: ${err.data.error}` : `Google OAuth failed (${res.status})`,
    );
  }
  return tokenResponseSchema.parse(body);
}

export async function refreshGoogleAccessToken(env: AppEnv, refreshToken: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: refreshToken,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = googleErrorSchema.safeParse(body);
    if (err.success && err.data.error === "invalid_grant") {
      throw new GoogleGrantRevokedError();
    }
    throw new Error(`Google token refresh failed (${res.status})`);
  }
  return tokenResponseSchema.parse(body);
}

export async function revokeGoogleToken(token: string): Promise<void> {
  await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  }).catch(() => {});
}

export type GoogleUserInfo = {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
};

export async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfo> {
  const res = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error("Failed to fetch Google account info.");
  const data = z
    .object({
      sub: z.string().min(1),
      email: z.string().email(),
      email_verified: z.boolean().optional(),
      name: z.string().optional(),
      picture: z.string().optional(),
    })
    .parse(await res.json());
  return {
    sub: data.sub,
    email: data.email.toLowerCase(),
    emailVerified: data.email_verified ?? false,
    name: data.name ?? null,
    picture: data.picture ?? null,
  };
}

export async function getValidGoogleHealthAccessToken(
  env: AppEnv,
  sourceRow: {
    id: string;
    refreshTokenEnc: string | null;
    accessTokenEnc: string | null;
    accessExpiresAt: number | null;
  },
): Promise<string> {
  const now = Date.now();
  if (
    sourceRow.accessTokenEnc &&
    sourceRow.accessExpiresAt &&
    now < sourceRow.accessExpiresAt - 60_000
  ) {
    return decryptSecret(sourceRow.accessTokenEnc, env.TOKEN_ENCRYPTION_KEY);
  }
  if (!sourceRow.refreshTokenEnc) throw new GoogleGrantRevokedError();
  const refreshToken = await decryptSecret(sourceRow.refreshTokenEnc, env.TOKEN_ENCRYPTION_KEY);
  const refreshed = await refreshGoogleAccessToken(env, refreshToken);
  const expiresAt = now + refreshed.expires_in * 1000;
  const accessEnc = await encryptSecret(refreshed.access_token, env.TOKEN_ENCRYPTION_KEY);
  const nextRefreshEnc = refreshed.refresh_token
    ? await encryptSecret(refreshed.refresh_token, env.TOKEN_ENCRYPTION_KEY)
    : sourceRow.refreshTokenEnc;

  await env.DB.prepare(
    "UPDATE data_sources SET access_token_enc = ?, access_expires_at = ?, refresh_token_enc = ?, updated_at = ? WHERE id = ?",
  )
    .bind(accessEnc, expiresAt, nextRefreshEnc, now, sourceRow.id)
    .run();

  return refreshed.access_token;
}
