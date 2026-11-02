import { timingSafeEqual } from "node:crypto";
import { drainOutbox } from "@/lib/email/outbox";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

// Scheduled delivery (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`). Emails are also
// sent straight after each decision; this run retries failures and queues the daily summary.
export const dynamic = "force-dynamic";

function authorised(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return (
    !!secret &&
    given.length === expected.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(expected))
  );
}

export async function GET(request: Request) {
  if (!authorised(request)) return new Response("Not found", { status: 404 });
  const service = createSupabaseServiceClient();
  await service.rpc("outbox_enqueue_daily_summary");
  const result = await drainOutbox(50);
  return Response.json(result);
}
