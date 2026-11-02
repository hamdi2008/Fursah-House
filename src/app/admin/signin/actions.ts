"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin/auth";
import { connectionFingerprint, withinRateLimit } from "@/lib/safeguards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { emailError } from "@/lib/validation";

export type AdminSignInState = { error?: string; email?: string };
export type Enrolment = { factorId: string; qr: string; secret: string } | { error: string };

const RATE = "Too many attempts. Wait a few minutes, then try again.";

export async function adminPassword(
  _prev: AdminSignInState,
  form: FormData,
): Promise<AdminSignInState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (emailError(email) || !password) return { error: "Enter your email and password.", email };
  if (!(await withinRateLimit("admin_signin", await connectionFingerprint())))
    return { error: RATE, email };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error)
    return {
      error:
        error.status === 429 ? RATE : "That email and password don’t match. Check and try again.",
      email,
    };
  const { data: member } = await supabase.rpc("admin_membership");
  if (member !== true) redirect("/admin/denied");
  redirect("/admin/signin");
}

/** Starts authenticator set-up. Earlier unfinished set-ups are discarded first. */
export async function startEnrolment(): Promise<Enrolment> {
  const supabase = await createSupabaseServerClient();
  const { data: member } = await supabase.rpc("admin_membership");
  if (member !== true) redirect("/admin/denied");
  const { data: factors } = await supabase.auth.mfa.listFactors();
  if (factors?.totp.length) redirect("/admin/signin");
  for (const f of factors?.all ?? []) {
    if (f.factor_type === "totp" && f.status === "unverified")
      await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Fursah House admin",
  });
  if (error || !data) return { error: "We couldn’t start set-up. Try again." };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function adminCode(
  _prev: AdminSignInState,
  form: FormData,
): Promise<AdminSignInState> {
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code))
    return { error: "Enter the 6-digit code from your authenticator app." };
  if (!(await withinRateLimit("admin_signin", await connectionFingerprint())))
    return { error: RATE };

  const supabase = await createSupabaseServerClient();
  const { data: member } = await supabase.rpc("admin_membership");
  if (member !== true) redirect("/admin/denied");
  const { data: factors } = await supabase.auth.mfa.listFactors();
  // Only factors that belong to this session's user; a factor id from the form must be one of them.
  const requested = String(form.get("factorId") ?? "");
  const factor =
    factors?.totp[0] ?? factors?.all.find((f) => f.id === requested && f.factor_type === "totp");
  if (!factor) redirect("/admin/signin");

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error)
    return {
      error:
        error.status === 429
          ? RATE
          : "That code didn’t work. Check the time on your phone and try again.",
    };
  await supabase.rpc("admin_record_event", { p_action: "Signed in" });
  redirect("/admin");
}

export async function adminSignOut() {
  const supabase = await createSupabaseServerClient();
  const { data: ok } = await supabase.rpc("is_admin");
  if (ok === true) await supabase.rpc("admin_record_event", { p_action: "Signed out" });
  await supabase.auth.signOut({ scope: "local" });
  redirect("/admin/signin");
}

export async function signOutOtherSessions(): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) return { ok: false, message: "We couldn’t sign out other sessions. Try again." };
  await supabase.rpc("admin_record_event", { p_action: "Signed out other sessions" });
  return { ok: true, message: "Other sessions signed out." };
}
