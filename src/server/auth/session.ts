import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { signPayload, verifyPayload } from "../crypto.ts";
import type { AppEnv } from "../env.ts";
import { publicUrl } from "../env.ts";

const COOKIE_NAME = "health_session";
const SESSION_TTL_SEC = 30 * 24 * 60 * 60; // 30 days

type SessionClaims = {
  uid: string;
  email: string;
  exp: number;
};

export async function setSessionCookie(
  c: Context<{ Bindings: AppEnv }>,
  userId: string,
  email: string,
): Promise<void> {
  const token = await signPayload(
    {
      uid: userId,
      email,
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
    },
    c.env.SESSION_SECRET,
  );
  const isHttps = publicUrl(c.env).startsWith("https://");
  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_TTL_SEC,
  });
}

export function clearSessionCookie(c: Context<{ Bindings: AppEnv }>): void {
  const isHttps = publicUrl(c.env).startsWith("https://");
  deleteCookie(c, COOKIE_NAME, { path: "/", secure: isHttps });
}

export async function readSession(
  c: Context<{ Bindings: AppEnv }>,
): Promise<{ userId: string; email: string } | null> {
  const raw = getCookie(c, COOKIE_NAME);
  if (!raw) return null;
  const claims = await verifyPayload<SessionClaims>(raw, c.env.SESSION_SECRET);
  if (!claims || typeof claims.uid !== "string" || typeof claims.exp !== "number") return null;
  if (claims.exp < Math.floor(Date.now() / 1000)) return null;
  return { userId: claims.uid, email: claims.email };
}
