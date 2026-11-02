import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdminUser = { id: string; email: string };

/**
 * Every admin page and action calls this. It asks the database (public.is_admin), which requires
 * both admin membership and an MFA-verified (aal2) session; nothing from the client is trusted.
 * Every admin SQL function and RLS policy checks the same thing again.
 */
export const requireAdmin = cache(async (): Promise<AdminUser> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/admin/signin");
  const { data: ok } = await supabase.rpc("is_admin");
  if (ok === true) return { id: data.user.id, email: data.user.email ?? "" };
  const { data: member } = await supabase.rpc("admin_membership");
  // A member without MFA finishes signing in; anyone else is turned away without admin data.
  redirect(member === true ? "/admin/signin" : "/admin/denied");
});

export type SignInStep =
  | { step: "password" }
  | { step: "code" }
  | { step: "enrol" }
  | { step: "done" }
  | { step: "denied" };

/** Where a visitor to /admin/signin is in the sign-in sequence. */
export async function adminSignInStep(): Promise<SignInStep> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { step: "password" };
  const { data: member } = await supabase.rpc("admin_membership");
  if (member !== true) return { step: "denied" };
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === "aal2") return { step: "done" };
  const { data: factors } = await supabase.auth.mfa.listFactors();
  return factors?.totp.length ? { step: "code" } : { step: "enrol" };
}
