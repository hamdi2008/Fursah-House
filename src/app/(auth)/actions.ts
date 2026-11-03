"use server";

import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { registrationOpen } from "@/lib/registration";
import { connectionFingerprint, withinRateLimit } from "@/lib/safeguards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { emailError, passwordError } from "@/lib/validation";

export type AuthBanner = "exists" | "credentials" | "rate" | "network" | "expired";
export type AuthState = {
  banner?: AuthBanner;
  fieldErrors?: Partial<Record<"email" | "password" | "password2" | "invite" | "adult", string>>;
  /** Echoed back so the form keeps what was typed (never the password). */
  email?: string;
  invite?: string;
};

const INVITE_ERRORS: Record<string, string> = {
  invalid: "That invitation code isn’t right. Check it, or ask the person who invited you.",
  revoked: "That invitation is no longer valid. Ask the person who invited you for a new one.",
  expired: "That invitation has expired. Ask the person who invited you for a new one.",
  used: "That invitation has already been used. Ask the person who invited you for a new one.",
  email: "That invitation is for a different email address. Use the address it was sent to.",
};

function bannerFor(error: { code?: string; status?: number; message?: string }): AuthBanner {
  if (error.code === "user_already_exists" || error.code === "email_exists") return "exists";
  if (error.code === "invalid_credentials") return "credentials";
  if (error.code?.startsWith("over_") || error.status === 429) return "rate";
  return "network";
}

/** Sends Supabase's one-time email link to the signed-in founder's own address. */
async function sendVerificationLink(email: string) {
  const supabase = await createSupabaseServerClient();
  return supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${publicEnv().siteUrl}/auth/confirm` },
  });
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const invite = String(form.get("invite") ?? "").trim();
  const open = await registrationOpen();
  const fieldErrors = {
    email: emailError(email),
    password: passwordError(password),
    invite: open || invite ? undefined : "Enter your invitation code.",
    adult:
      form.get("adult") === "on" ? undefined : "Confirm you’re 18 or older to create an account.",
  };
  const echo = { email, invite };
  if (Object.values(fieldErrors).some(Boolean)) return { fieldErrors, ...echo };

  // Supabase Auth has its own limits too; this one is per connection and invisible to the user.
  if (!(await withinRateLimit("signup", await connectionFingerprint())))
    return { banner: "rate", ...echo };
  if (!open) {
    const { data: status } = await createSupabaseServiceClient().rpc("check_invitation", {
      p_code: invite,
      p_email: email,
    });
    if (status !== "ok")
      return {
        fieldErrors: { invite: INVITE_ERRORS[status ?? "invalid"] ?? INVITE_ERRORS.invalid },
        ...echo,
      };
  }
  const supabase = await createSupabaseServerClient();
  // The database redeems the code as the account is created (and refuses the account without it).
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    ...(open ? {} : { options: { data: { invite_code: invite } } }),
  });
  if (error && !open && error.status === 500)
    return { fieldErrors: { invite: INVITE_ERRORS.used }, ...echo };
  if (error) return { banner: bannerFor(error), ...echo };
  // With auto-confirm on, signing up an existing address returns a user without identities.
  if (data.user && data.user.identities?.length === 0) return { banner: "exists", ...echo };

  await sendVerificationLink(email);
  redirect("/verify");
}

export async function logIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const fieldErrors = {
    email: emailError(email),
    password: password ? undefined : "Enter your password.",
  };
  if (fieldErrors.email || fieldErrors.password) return { fieldErrors, email };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { banner: bannerFor(error), email };

  const next = String(form.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}

export async function requestPasswordReset(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = String(form.get("email") ?? "").trim();
  const err = emailError(email);
  if (err) return { fieldErrors: { email: err }, email };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${publicEnv().siteUrl}/auth/confirm`,
  });
  // Never reveal whether an account exists; only surface rate limiting.
  if (error && bannerFor(error) === "rate") return { banner: "rate", email };
  redirect(`/forgot/sent?email=${encodeURIComponent(email)}`);
}

export async function updatePassword(_prev: AuthState, form: FormData): Promise<AuthState> {
  const password = String(form.get("password") ?? "");
  const password2 = String(form.get("password2") ?? "");
  const fieldErrors = {
    password: passwordError(password),
    password2: password === password2 ? undefined : "The passwords don’t match.",
  };
  if (fieldErrors.password || fieldErrors.password2) return { fieldErrors };

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { banner: "expired" };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { banner: bannerFor(error) };
  redirect("/reset/done");
}

export type ResendState = { sent?: boolean; error?: "rate" | "network" | "signed_out" };

export async function resendVerification(): Promise<ResendState> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) return { error: "signed_out" };
  if (!(await withinRateLimit("verify_send", data.user.id))) return { error: "rate" };
  const { error } = await sendVerificationLink(data.user.email);
  if (error) return { error: bannerFor(error) === "rate" ? "rate" : "network" };
  return { sent: true };
}

export async function logOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}

/** "Use a different email": until account settings exist (M3), start again with a new account. */
export async function startOverWithDifferentEmail() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/join");
}

/**
 * Second step of an emailed link. The link opens a page with a button (rather than verifying on
 * GET) so that mail scanners that pre-open links can't use up the one-time token.
 */
export async function confirmEmailLink(form: FormData) {
  const tokenHash = String(form.get("token_hash") ?? "");
  const raw = form.get("type");
  const type = raw === "recovery" ? "recovery" : raw === "email_change" ? "email_change" : "email";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });

  if (type === "recovery") redirect(error ? "/reset/expired" : "/reset");
  // Email changes need both links; the new address is then verified separately to publish.
  if (type === "email_change")
    redirect(error ? "/verify/expired" : "/dashboard/settings?email=confirmed");
  if (error) redirect("/verify/expired");

  // The session just created carries amr "otp"; the database checks that before recording it.
  const { error: recordError } = await supabase.rpc("record_email_verification");
  redirect(recordError ? "/verify/expired" : "/verified");
}
