import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Service-role client for the few server-side jobs visitors and founders must not do themselves:
 *   - copying re-encoded images into the public media bucket on publish
 *   - checking rate limits
 *   - visitor report intake and page-view / Respond-click counting (after rate limiting)
 *   - reconsideration requests through a signed email link (after the signature is verified)
 *   - delivering the email outbox
 * Never use it to read or change founder content; the database functions called with the
 * user's own session are the only path for that.
 */
export function createSupabaseServiceClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set (server-only).");
  return createClient<Database>(publicEnv().supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
