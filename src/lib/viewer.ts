import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Who's looking at a public page, for the header only. Grants nothing: every page re-checks. */
export type Viewer = { email: string; admin: boolean } | null;

export const getViewer = cache(async (): Promise<Viewer> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  // Membership only decides whether to show the Admin link; /admin still requires MFA (aal2).
  const { data: member } = await supabase.rpc("admin_membership");
  return { email: typeof claims.email === "string" ? claims.email : "", admin: member === true };
});
