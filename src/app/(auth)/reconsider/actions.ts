"use server";

import { revalidatePath } from "next/cache";
import { appealSecret, verifyAppealToken } from "@/lib/appeals/link";
import { deliverSoon } from "@/lib/email/outbox";
import { connectionFingerprint, withinRateLimit } from "@/lib/safeguards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export type AppealResult = { ok: true; number: number } | { ok: false; message: string };

const MESSAGES: Record<string, string> = {
  explanation_required: "Add a short explanation.",
  already_requested: "You’ve already asked us to reconsider this decision.",
  nothing_to_reconsider: "There’s nothing to reconsider any more. Refresh to see the latest.",
  rate_limited: "You’ve sent several requests recently. Please try again tomorrow.",
  not_found: "This link isn’t valid.",
  not_eligible: "You can send new information only after we’ve upheld a decision.",
};

export type AppealKind = "standard" | "new_information";

function result(data: unknown, error: { message: string } | null): AppealResult {
  if (error)
    return {
      ok: false,
      message:
        MESSAGES[error.message] ?? "We couldn’t send your request just now. Please try again.",
    };
  deliverSoon();
  return { ok: true, number: Number(data) };
}

/** From the emailed link: the signature proves it came from our email; no sign-in needed. */
export async function submitAppealViaLink(
  token: string,
  explanation: string,
  kind: AppealKind = "standard",
): Promise<AppealResult> {
  const check = verifyAppealToken(token, appealSecret());
  if (!check.ok) return { ok: false, message: MESSAGES.not_found };
  if (!(await withinRateLimit("appeal", await connectionFingerprint())))
    return { ok: false, message: MESSAGES.rate_limited };
  const { data, error } = await createSupabaseServiceClient().rpc("link_submit_appeal", {
    p_decision: check.decisionId,
    p_explanation: explanation.slice(0, 1000),
    p_kind: kind,
  });
  return result(data, error);
}

/** From the dashboard, as the signed-in founder. */
export async function submitAppealSignedIn(
  decisionId: string,
  explanation: string,
  kind: AppealKind = "standard",
): Promise<AppealResult> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("submit_appeal", {
    p_decision: decisionId,
    p_explanation: explanation.slice(0, 1000),
    p_kind: kind,
  });
  const r = result(data, error);
  if (r.ok) revalidatePath("/dashboard", "layout");
  return r;
}
