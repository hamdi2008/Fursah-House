import "server-only";
import { after } from "next/server";
import { appealSecret, appealToken } from "@/lib/appeals/link";
import { publicEnv } from "@/lib/env";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { sendEmail } from "./send";
import { renderOutboxEmail } from "./templates";

/**
 * Delivers due outbox messages. Messages are written in the same transaction as the decision or
 * report that caused them; delivery happens here, with retries and back-off handled in SQL
 * (outbox_claim / outbox_complete). Safe to run concurrently: claims skip locked rows.
 */
export async function drainOutbox(limit = 20): Promise<{ sent: number; failed: number }> {
  const service = createSupabaseServiceClient();
  const { data, error } = await service.rpc("outbox_claim", { p_limit: limit });
  if (error) throw new Error(`Outbox claim failed: ${error.message}`);
  let sent = 0;
  let failed = 0;
  for (const m of data ?? []) {
    let problem: string | null = null;
    try {
      const to = m.to_admin ? process.env.ADMIN_ALERT_EMAIL : m.to_email;
      const payload = { ...((m.payload ?? {}) as Record<string, unknown>) };
      // Removal and restriction emails carry a signed 30-day reconsideration link.
      if (
        (m.template === "remove_content" || m.template === "restrict_account") &&
        typeof payload.decision_id === "string"
      )
        payload.reconsider_url = `${publicEnv().siteUrl}/reconsider/${appealToken(
          payload.decision_id,
          new Date(m.created_at),
          appealSecret(),
        )}`;
      const email = renderOutboxEmail({ template: m.template, payload }, publicEnv().siteUrl);
      if (!to) problem = m.to_admin ? "ADMIN_ALERT_EMAIL is not set" : "Recipient has no email";
      else if (!email) problem = `Unknown template ${m.template}`;
      else await sendEmail({ to, ...email });
    } catch (e) {
      problem = e instanceof Error ? e.message : "Send failed";
    }
    await service.rpc("outbox_complete", { p_id: m.id, p_ok: !problem, p_error: problem ?? "" });
    if (problem) failed++;
    else sent++;
  }
  return { sent, failed };
}

/** Sends queued emails once the current response has finished. */
export function deliverSoon() {
  after(async () => {
    try {
      await drainOutbox();
    } catch (e) {
      // The scheduled run picks up anything left; nothing is lost.
      console.error("Outbox delivery deferred:", e);
    }
  });
}
