import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Anonymous, cookie-free client for public pages. It can only read the public_* views,
 * so a public page can never show a draft, even by mistake.
 */
export function createSupabasePublicClient() {
  const { supabaseUrl, supabasePublishableKey } = publicEnv();
  return createClient<Database>(supabaseUrl, supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
