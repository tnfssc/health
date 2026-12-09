import { spec } from "mcp-google-health";
import { z } from "zod";

const authorizeUrl = "https://accounts.google.com/o/oauth2/v2/auth";
const revokeUrl = "https://oauth2.googleapis.com/revoke";

/** Read-only for now: fewer restricted scopes, and nothing an agent does can change a user's data. */
export const healthScopes = spec.scopes.read.map((scope) => `${spec.scopes.prefix}${scope}`);
const identityScopes = ["openid", "email"];

export type GoogleClient = {
  clientId: string;
  clientSecret: string;
  tokenUrl: string;
  fetch: typeof fetch;
};

/** The user revoked access or the grant expired; only a new sign-in fixes it. */
export class GoogleGrantRevoked extends Error {}

export function googleAuthUrl(
  client: GoogleClient,
  options: { redirectUri: string; state: string; codeChallenge: string; health: boolean },
): string {
  const url = new URL(authorizeUrl);
  url.search = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: options.redirectUri,
    response_type: "code",
    scope: [...identityScopes, ...(options.health ? healthScopes : [])].join(" "),
    state: options.state,
    code_challenge: options.codeChallenge,
    code_challenge_method: "S256",
    ...(options.health
      ? { access_type: "offline", prompt: "consent", include_granted_scopes: "true" }
      : { prompt: "select_account" }),
  }).toString();
  return url.toString();
}

const tokenResponse = z.object({
  access_token: z.string().regex(/^[\x21-\x7E]+$/),
  expires_in: z.number().positive(),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().optional(),
  id_token: z.string().optional(),
});
export type GoogleTokens = z.infer<typeof tokenResponse>;

async function postToken(client: GoogleClient, form: Record<string, string>) {
  let response: Response;
  let data: unknown;
  try {
    response = await client.fetch(client.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: client.clientId,
        client_secret: client.clientSecret,
        ...form,
      }).toString(),
    });
    data = await response.json();
  } catch {
    throw new Error("Google sign-in failed.");
  }
  if (!response.ok) {
    const error = z.object({ error: z.string() }).safeParse(data);
    if (error.success && error.data.error === "invalid_grant") throw new GoogleGrantRevoked();
    throw new Error("Google sign-in failed.");
  }
  const parsed = tokenResponse.safeParse(data);
  if (!parsed.success) throw new Error("Google sign-in failed.");
  return parsed.data;
}

export function exchangeCode(
  client: GoogleClient,
  code: string,
  codeVerifier: string,
  redirectUri: string,
): Promise<GoogleTokens> {
  return postToken(client, {
    grant_type: "authorization_code",
    code,
    code_verifier: codeVerifier,
    redirect_uri: redirectUri,
  });
}

export function refreshAccessToken(
  client: GoogleClient,
  refreshToken: string,
): Promise<GoogleTokens> {
  return postToken(client, { grant_type: "refresh_token", refresh_token: refreshToken });
}

export async function revokeToken(client: GoogleClient, token: string): Promise<void> {
  try {
    await client.fetch(revokeUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }).toString(),
    });
  } catch {
    // Best effort: the user can still remove access at myaccount.google.com/permissions.
  }
}

const idClaims = z.object({ sub: z.string().min(1), email: z.string().min(1) });

/**
 * Reads the ID token's claims without checking its signature. That is safe here because the
 * token came straight from Google's token endpoint over TLS (OpenID Connect Core 3.1.3.7).
 */
export function identity(tokens: GoogleTokens): { sub: string; email: string } {
  const payload = tokens.id_token?.split(".")[1];
  if (!payload) throw new Error("Google did not return an ID token.");
  return idClaims.parse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
}
