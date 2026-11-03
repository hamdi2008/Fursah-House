import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Whether anyone can create a founder account. While it's false (the soft launch), sign-up needs
 * an invitation code; an admin switches it in Settings.
 */
export async function registrationOpen() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("registration_open");
  // Fail closed: if we can't tell, ask for an invitation (the database enforces it anyway).
  return !error && data === true;
}
