import { describe, expect, it } from "vitest";
import {
  constantTimeEqual,
  decryptSecret,
  encryptSecret,
  pkceS256,
  randomToken,
  sha256Hex,
  signPayload,
  verifyPayload,
} from "../src/server/crypto.ts";

describe("crypto (Web Crypto)", () => {
  const keyB64 = btoa(String.fromCharCode(...new Uint8Array(32).fill(42)));

  it("round-trips AES-256-GCM encryption", async () => {
    const enc = await encryptSecret("super-secret-refresh-token", keyB64);
    expect(enc.startsWith("v1.")).toBe(true);
    expect(enc).not.toContain("super-secret");
    const dec = await decryptSecret(enc, keyB64);
    expect(dec).toBe("super-secret-refresh-token");
  });

  it("signs and verifies HMAC payloads and rejects tampering", async () => {
    const token = await signPayload({ uid: "u1", email: "a@b.com" }, "secret-1");
    const ok = await verifyPayload<{ uid: string; email: string }>(token, "secret-1");
    expect(ok).toEqual({ uid: "u1", email: "a@b.com" });
    expect(await verifyPayload(token, "wrong-secret")).toBeNull();
    expect(await verifyPayload(`${token}x`, "secret-1")).toBeNull();
  });

  it("computes deterministic SHA-256 hex and PKCE S256", async () => {
    const h = await sha256Hex("hello");
    expect(h).toHaveLength(64);
    const challenge = await pkceS256("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk");
    expect(challenge).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    expect(constantTimeEqual(randomToken(16), "x")).toBe(false);
  });
});
