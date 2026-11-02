import { createHmac, timingSafeEqual } from "node:crypto";

// Reconsideration links in decision emails: `<decisionId>.<expiry>.<signature>`, signed with
// APPEAL_LINK_SECRET (server only). They carry no personal data, expire after 30 days, and only
// lead to the one decision they were issued for. One request per decision makes them effectively
// single-use; signed-in founders can always reach the same page from their dashboard.

export const LINK_DAYS = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(`appeal:${payload}`).digest("base64url");
}

export function appealToken(decisionId: string, issuedAt: Date, secret: string): string {
  const exp = Math.floor(issuedAt.getTime() / 1000) + LINK_DAYS * 24 * 3600;
  const payload = `${decisionId}.${exp}`;
  return `${payload}.${sign(payload, secret)}`;
}

export type TokenCheck = { ok: true; decisionId: string } | { ok: false };

export function verifyAppealToken(token: string, secret: string, now = Date.now()): TokenCheck {
  const parts = token.split(".");
  if (parts.length !== 3 || !secret) return { ok: false };
  const [decisionId, exp, sig] = parts;
  if (!UUID.test(decisionId) || !/^\d{9,11}$/.test(exp)) return { ok: false };
  const expected = Buffer.from(sign(`${decisionId}.${exp}`, secret));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false };
  if (Number(exp) * 1000 < now) return { ok: false };
  return { ok: true, decisionId };
}

export function appealSecret(): string {
  const s = process.env.APPEAL_LINK_SECRET;
  if (!s || s.length < 32)
    throw new Error("APPEAL_LINK_SECRET is not set (server-only, 32+ chars).");
  return s;
}
