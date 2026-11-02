import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

/**
 * A salted hash of the visitor's connection that changes every day. Used only for rate limits
 * and merging duplicate reports; the IP address itself is never stored.
 */
export async function connectionFingerprint(): Promise<string> {
  const h = await headers();
  // On Vercel these headers are set by the platform from the real client address (client-sent
  // values are overwritten). Behind any other proxy, make sure it does the same.
  const ip = (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "unknown").trim();
  const secret = process.env.FINGERPRINT_SECRET;
  if (!secret && process.env.NODE_ENV === "production")
    throw new Error("FINGERPRINT_SECRET is not set.");
  const day = new Date().toISOString().slice(0, 10);
  return createHmac("sha256", secret ?? "local-development-only")
    .update(`${ip}|${day}`)
    .digest("hex");
}

export type LimitedAction =
  "signup" | "report" | "track" | "verify_send" | "admin_signin" | "appeal";

/** True if the action is allowed (and counts it). Fails closed if the check itself fails. */
export async function withinRateLimit(action: LimitedAction, subject: string): Promise<boolean> {
  const { data, error } = await createSupabaseServiceClient().rpc("check_rate_limit", {
    p_action: action,
    p_subject: subject,
  });
  return !error && data === true;
}
