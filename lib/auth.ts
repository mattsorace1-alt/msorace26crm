import { createHmac, timingSafeEqual } from "crypto";

export const AUTH_COOKIE = "crm_auth";

// Signed with a server-only secret so the cookie can't just be forged by
// setting `crm_auth=anything` in devtools — the value has to be an HMAC of
// a fixed payload keyed by SESSION_SECRET, which only the server knows.
function sign(payload: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET isn't set.");
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function makeAuthToken(): string {
  return sign("authenticated");
}

export function validAuthToken(token: string): boolean {
  try {
    const expected = Buffer.from(makeAuthToken());
    const actual = Buffer.from(token);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function checkPassword(password: string): boolean {
  const expected = process.env.CRM_ACCESS_PASSWORD;
  if (!expected) throw new Error("CRM_ACCESS_PASSWORD isn't set.");
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
