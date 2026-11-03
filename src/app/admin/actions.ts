"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/dashboard/actions";
import { requireAdmin } from "@/lib/admin/auth";
import { deliverSoon } from "@/lib/email/outbox";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Every admin mutation is a single SQL function call: it re-checks admin + MFA, validates the
// transition, and writes the decision, state, report update, activity and email in one
// transaction. These actions only translate refusals into plain words.

export type DecisionAction =
  "remove_content" | "restore_content" | "restrict_account" | "reinstate_account" | "release_hold";

const MESSAGES: Record<string, string> = {
  not_admin: "Your admin session has ended. Sign in again.",
  reason_required: "Add a reason.",
  already_removed: "This was already removed. Refresh to see the latest state.",
  not_removed: "This isn’t removed. Refresh to see the latest state.",
  already_restricted: "This account is already restricted.",
  not_restricted: "This account isn’t restricted.",
  no_active_hold: "Nothing is held for review here any more.",
  not_published: "Only published content can be removed.",
  not_found: "This no longer exists.",
  newer_decision:
    "A newer decision exists for this. Reversing this one would undo it, so act on the newer decision instead.",
  already_decided: "This request has already been decided. Refresh to see the outcome.",
  invalid: "That didn’t work. Refresh the page and try again.",
};

function fail(error: { message: string }): ActionResult {
  return {
    ok: false,
    message: MESSAGES[error.message] ?? "That didn’t work. Refresh the page and try again.",
  };
}

export async function decide(input: {
  action: DecisionAction;
  targetType: "founder" | "project" | "opportunity";
  targetId: string;
  reason: string;
  note: string;
  reportId?: string | null;
  resolveReport?: boolean;
}): Promise<ActionResult> {
  await requireAdmin();
  if (!input.reason.trim()) return { ok: false, message: MESSAGES.reason_required };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_decide", {
    p_action: input.action,
    p_target_type: input.targetType,
    p_target_id: input.targetId,
    p_reason: input.reason.slice(0, 1000),
    p_internal_note: input.note.slice(0, 2000),
    // Nullable in SQL; the generated types don't model optional uuid arguments.
    p_report_id: (input.reportId ?? null) as string,
    p_resolve_report: !!input.resolveReport,
  });
  if (error) return fail(error);
  deliverSoon();
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function setReportStatus(
  reportId: string,
  status: "new" | "in_review" | "resolved" | "dismissed",
  reason = "",
): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_set_report_status", {
    p_report_id: reportId,
    p_status: status,
    p_reason: reason.slice(0, 1000),
  });
  if (error) return fail(error);
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export type SettingsState = { ok?: boolean; message?: string };

export async function updateSettings(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_update_settings", {
    p_alert_mode: form.get("alert_mode") === "all" ? "all" : "important",
    p_daily_summary: form.get("daily_summary") === "on",
    p_hold_suspicious_links: form.get("hold_suspicious_links") === "on",
    p_merge_duplicate_reports: form.get("merge_duplicate_reports") === "on",
  });
  if (error)
    return { ok: false, message: MESSAGES[error.message] ?? "Settings weren’t saved. Try again." };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Settings saved." };
}

export async function startAppealReview(appealId: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_appeal_start_review", { p_appeal: appealId });
  if (error) return fail(error);
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function resolveAppeal(
  appealId: string,
  outcome: "upheld" | "reversed",
  reason: string,
  note: string,
): Promise<ActionResult> {
  await requireAdmin();
  if (!reason.trim()) return { ok: false, message: MESSAGES.reason_required };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_resolve_appeal", {
    p_appeal: appealId,
    p_outcome: outcome,
    p_reason: reason.slice(0, 1000),
    p_internal_note: note.slice(0, 2000),
  });
  if (error) return fail(error);
  deliverSoon();
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function setRegistration(
  _prev: SettingsState,
  form: FormData,
): Promise<SettingsState> {
  await requireAdmin();
  const mode = form.get("registration") === "open" ? "open" : "invite";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_set_registration", { p_mode: mode });
  if (error)
    return { ok: false, message: MESSAGES[error.message] ?? "That wasn’t saved. Try again." };
  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message:
      mode === "open"
        ? "Registration is open. Anyone can create a founder account."
        : "Registration is invitation-only.",
  };
}

export type InvitationState = { ok?: boolean; message?: string; code?: string };

export async function createInvitation(
  _prev: InvitationState,
  form: FormData,
): Promise<InvitationState> {
  await requireAdmin();
  const uses = Number(form.get("uses"));
  const days = Number(form.get("days"));
  const email = String(form.get("email") ?? "").trim();
  if (!Number.isInteger(uses) || uses < 1 || uses > 100)
    return { ok: false, message: "Uses must be a whole number from 1 to 100." };
  if (!Number.isInteger(days) || days < 1 || days > 90)
    return { ok: false, message: "Valid for must be from 1 to 90 days." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { ok: false, message: "Enter a valid email address, or leave it empty." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_create_invitation", {
    p_note: String(form.get("note") ?? ""),
    p_max_uses: uses,
    p_days: days,
    p_email: email,
  });
  if (error || !data)
    return { ok: false, message: MESSAGES[error?.message ?? ""] ?? "No invitation was created." };
  revalidatePath("/admin/settings");
  return { ok: true, code: data, message: "Invitation created. Copy the link now." };
}

export async function revokeInvitation(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_revoke_invitation", { p_id: id });
  if (error) return fail(error);
  revalidatePath("/admin/settings");
  return { ok: true };
}
