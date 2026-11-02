"use server";

import { deliverSoon } from "@/lib/email/outbox";
import { connectionFingerprint, withinRateLimit } from "@/lib/safeguards";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export type ReportReason = "spam_misleading" | "suspicious_fraud" | "inappropriate" | "other";
export type ReportResult = { ok: true } | { ok: false; message: string };

const REASONS: ReportReason[] = ["spam_misleading", "suspicious_fraud", "inappropriate", "other"];

/**
 * Visitor report. No account needed. The connection is rate limited and repeat reports from it
 * are merged; nothing about the reporter is stored beyond a daily hash that is cleared after 24h.
 * Reports never change the content itself.
 */
export async function submitReport(
  targetType: "founder" | "project" | "opportunity",
  targetId: string,
  reason: ReportReason,
  details: string,
): Promise<ReportResult> {
  if (!REASONS.includes(reason) || !["founder", "project", "opportunity"].includes(targetType)) {
    return { ok: false, message: "Choose a reason for your report." };
  }
  const fingerprint = await connectionFingerprint();
  if (!(await withinRateLimit("report", fingerprint))) {
    return {
      ok: false,
      message: "We’ve received several reports from you recently. Please try again later.",
    };
  }
  const { error } = await createSupabaseServiceClient().rpc("submit_report", {
    p_target_type: targetType,
    p_target_id: targetId,
    p_reason: reason,
    p_details: details.slice(0, 1000),
    p_fingerprint: fingerprint,
  });
  if (error) {
    return {
      ok: false,
      message:
        error.message === "not_found"
          ? "This page isn’t available to report any more."
          : "We couldn’t send your report just now. Please try again.",
    };
  }
  // Admin alerts (if this report needs one) were queued with it; send them after responding.
  deliverSoon();
  return { ok: true };
}
