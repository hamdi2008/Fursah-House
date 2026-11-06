"use server";

import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { deliverSoon } from "@/lib/email/outbox";
import { escapeHtml, sendEmail } from "@/lib/email/send";
import { publicEnv } from "@/lib/env";
import {
  normaliseImage,
  publishDraftImage,
  signedDraftUrl,
  storeDraftImage,
} from "@/lib/media/images";
import { withinRateLimit } from "@/lib/safeguards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { emailError, passwordError } from "@/lib/validation";

// Dashboard mutations. Each one re-reads the session; the SQL functions enforce ownership,
// eligibility and restrictions. Errors come back as short codes mapped to plain language here.

export type ActionResult =
  { ok: true; slug?: string; held?: boolean } | { ok: false; message: string };

const MESSAGES: Record<string, string> = {
  email_not_verified: "Verify your email to publish.",
  finish_setup: "Finish setting up your page first.",
  not_allowed: "Your account can’t publish right now.",
  profile_incomplete: "Finish the missing items first.",
  project_incomplete: "Finish the missing items first.",
  opportunity_incomplete: "Finish the missing items first.",
  response_email_not_verified: "Verify the response email first. We’ll email it a link.",
  linked_project_not_published:
    "Publish the linked business or project first, or choose “Not linked”.",
  too_many_drafts: "You have a lot of unfinished drafts. Finish or delete some first.",
  not_found: "We couldn’t find that. It may have been deleted.",
  rate_limited: "Too many attempts. Wait a little, then try again.",
};

async function db() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return { supabase, user: data.user };
}

function fail(error: { message?: string } | null): { ok: false; message: string } {
  return {
    ok: false,
    message:
      MESSAGES[error?.message ?? ""] ?? "Something went wrong. Your work is saved; try again.",
  };
}

/* ------------------------------------------------------------------ create / delete */

export async function createProject() {
  const { supabase } = await db();
  const { data, error } = await supabase.rpc("create_project_draft");
  if (error || !data)
    redirect(`/dashboard/projects?error=${encodeURIComponent(error?.message ?? "failed")}`);
  redirect(`/dashboard/projects/${data}`);
}

export async function createOpportunity(projectId: string | null) {
  const { supabase } = await db();
  const { data, error } = await supabase.rpc("create_opportunity_draft", {
    p_project_id: projectId as string,
  });
  if (error || !data)
    redirect(`/dashboard/opportunities?error=${encodeURIComponent(error?.message ?? "failed")}`);
  redirect(`/dashboard/opportunities/${data}`);
}

export async function deleteDraft(
  kind: "project" | "opportunity",
  id: string,
): Promise<ActionResult> {
  const { supabase } = await db();
  const { error } = await supabase.rpc("delete_draft", { p_kind: kind, p_id: id });
  if (error) return fail(error);
  redirect(kind === "project" ? "/dashboard/projects" : "/dashboard/opportunities");
}

/* ------------------------------------------------------------------ publish / unpublish */

/** Publish functions return { slug?, held }. A held publish is waiting for a quick review. */
function published(data: unknown): ActionResult {
  const r = (data ?? {}) as { slug?: string; held?: boolean };
  return { ok: true, slug: r.slug, held: !!r.held };
}

export async function publishProfile(): Promise<ActionResult> {
  const { supabase, user } = await db();
  const { data: d } = await supabase
    .from("founder_profile_drafts")
    .select("photo_path")
    .eq("founder_id", user.id)
    .single();
  if (!(await publishDraftImage(d?.photo_path ?? null)))
    return { ok: false, message: "We couldn’t prepare your photo. Try again." };
  const { data, error } = await supabase.rpc("publish_profile");
  return error ? fail(error) : published(data);
}

export async function publishProject(id: string): Promise<ActionResult> {
  const { supabase } = await db();
  const { data: d } = await supabase
    .from("project_drafts")
    .select("logo_path")
    .eq("project_id", id)
    .single();
  if (!(await publishDraftImage(d?.logo_path ?? null)))
    return { ok: false, message: "We couldn’t prepare the image. Try again." };
  const { data, error } = await supabase.rpc("publish_project", { p_project_id: id });
  return error ? fail(error) : published(data);
}

export async function publishOpportunity(id: string): Promise<ActionResult> {
  const { supabase } = await db();
  const { data, error } = await supabase.rpc("publish_opportunity", { p_opportunity_id: id });
  return error ? fail(error) : published(data);
}

export async function unpublishItem(
  kind: "project" | "opportunity",
  id: string,
): Promise<ActionResult> {
  const { supabase } = await db();
  const { error } = await supabase.rpc("unpublish_item", { p_kind: kind, p_id: id });
  return error ? fail(error) : { ok: true };
}

export async function setOpportunityStatus(
  id: string,
  status: "open" | "paused" | "closed",
): Promise<ActionResult> {
  const { supabase } = await db();
  const { error } = await supabase.rpc("set_opportunity_status", { p_id: id, p_status: status });
  return error ? fail(error) : { ok: true };
}

export async function setPresenceHidden(hidden: boolean): Promise<ActionResult> {
  const { supabase } = await db();
  const { error } = await supabase.rpc("set_presence_hidden", { p_hidden: hidden });
  return error ? fail(error) : { ok: true };
}

/* ------------------------------------------------------------------ images */

export type UploadResult =
  { ok: true; url: string | null; path: string } | { ok: false; message: string };

export async function uploadImage(
  target: "profile" | { projectId: string },
  form: FormData,
): Promise<UploadResult> {
  const { supabase, user } = await db();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0)
    return { ok: false, message: "Choose an image to upload." };
  const image = await normaliseImage(await file.arrayBuffer());
  if (image === "too_large")
    return { ok: false, message: "That image is over 5 MB. Choose a smaller one." };
  if (typeof image === "string") return { ok: false, message: "Use a JPEG, PNG or WebP image." };
  const path = await storeDraftImage(user.id, image);
  if (!path) return { ok: false, message: "We couldn’t upload that. Try again." };
  const { error } =
    target === "profile"
      ? await supabase.rpc("set_profile_photo", { p_path: path })
      : await supabase.rpc("set_project_logo", { p_project_id: target.projectId, p_path: path });
  if (error) return fail(error);
  return { ok: true, url: await signedDraftUrl(path), path };
}

export async function removeImage(
  target: "profile" | { projectId: string },
): Promise<ActionResult> {
  const { supabase } = await db();
  const { error } =
    target === "profile"
      ? await supabase.rpc("set_profile_photo", { p_path: null as unknown as string })
      : await supabase.rpc("set_project_logo", {
          p_project_id: target.projectId,
          p_path: null as unknown as string,
        });
  return error ? fail(error) : { ok: true };
}

/* ------------------------------------------------------------------ response email verification */

export async function sendResponseEmailVerification(
  email: string,
): Promise<ActionResult & { status?: string }> {
  const { supabase, user } = await db();
  const address = email.trim().toLowerCase();
  if (emailError(address))
    return { ok: false, message: "Enter a full email address, like name@example.com." };
  if (!(await withinRateLimit("verify_send", user.id)))
    return { ok: false, message: MESSAGES.rate_limited };
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  const { data, error } = await supabase.rpc("request_response_email_verification", {
    p_email: address,
    p_token_hash: hash,
  });
  if (error) return fail(error);
  if (data === "already_verified") return { ok: true, status: "already_verified" };
  const link = `${publicEnv().siteUrl}/confirm-response-email?token=${token}`;
  try {
    await sendEmail({
      to: address,
      subject: "Confirm this address for Fursah House responses",
      text: `A founder on Fursah House wants people to respond to their opportunity at this address.\n\nIf that's you, confirm it here (the link works once, for 24 hours):\n${link}\n\nIf you don't know about this, ignore this email and nothing will be shown.`,
      html: `<p>A founder on Fursah House wants people to respond to their opportunity at this address.</p><p>If that’s you, confirm it here. The link works once, for 24 hours.</p><p><a href="${escapeHtml(link)}">Confirm this address</a></p><p>If you don’t know about this, ignore this email and nothing will be shown.</p>`,
    });
  } catch {
    return { ok: false, message: "We couldn’t send the email just now. Try again in a moment." };
  }
  return { ok: true, status: "sent" };
}

/* ------------------------------------------------------------------ account */

export type AccountState = {
  ok?: boolean;
  message?: string;
  field?: Record<string, string | undefined>;
};

async function checkPassword(email: string, password: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return !error;
}

export async function changeEmail(_prev: AccountState, form: FormData): Promise<AccountState> {
  const { supabase, user } = await db();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const field = {
    email: emailError(email),
    password: password ? undefined : "Enter your current password.",
  };
  if (field.email || field.password) return { field };
  if (!(await checkPassword(user.email ?? "", password)))
    return { field: { password: "That password isn’t right." } };
  const { error } = await supabase.auth.updateUser(
    { email },
    { emailRedirectTo: `${publicEnv().siteUrl}/auth/confirm` },
  );
  if (error)
    return {
      message:
        error.code === "email_exists"
          ? "That email is already used by another account."
          : "We couldn’t start the change. Try again.",
    };
  return {
    ok: true,
    message: `We sent confirmation links to ${user.email} and ${email}. Open both to finish. After that, verify the new address to publish.`,
  };
}

export async function changePassword(_prev: AccountState, form: FormData): Promise<AccountState> {
  const { supabase, user } = await db();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("password") ?? "");
  const field = {
    current: current ? undefined : "Enter your current password.",
    password: passwordError(next),
  };
  if (field.current || field.password) return { field };
  if (!(await checkPassword(user.email ?? "", current)))
    return { field: { current: "That password isn’t right." } };
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return { message: "We couldn’t change your password. Try a different one." };
  return { ok: true, message: "Password changed." };
}

export async function requestDeletion(_prev: AccountState, form: FormData): Promise<AccountState> {
  const { supabase, user } = await db();
  const password = String(form.get("password") ?? "");
  if (!password) return { field: { password: "Enter your password to confirm." } };
  if (!(await checkPassword(user.email ?? "", password)))
    return { field: { password: "That password isn’t right." } };
  const { error } = await supabase.rpc("set_deletion_requested", { p_requested: true });
  if (error)
    return {
      message:
        error.message === "admin_account"
          ? "Admin accounts can’t be deleted here."
          : "We couldn’t record the request. Try again.",
    };
  deliverSoon();
  redirect("/dashboard/settings");
}

export async function cancelDeletion(): Promise<ActionResult> {
  const { supabase } = await db();
  const { error } = await supabase.rpc("set_deletion_requested", { p_requested: false });
  return error ? fail(error) : { ok: true };
}
