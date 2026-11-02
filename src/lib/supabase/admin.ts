import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

/**
 * Service-role client. Used for exactly one thing: writing re-encoded images into the public
 * media bucket when a founder publishes. Never import this into anything that reads or writes
 * founder content; the database functions are the only path for that.
 */
export function createSupabaseMediaWriter() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set (server-only).");
  return createClient(publicEnv().supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
