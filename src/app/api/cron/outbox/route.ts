import { cronAuthorised } from "@/lib/cron";
import { drainOutbox } from "@/lib/email/outbox";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

// Scheduled delivery. Emails are also sent straight after each decision; this run retries
// failures and queues the daily summary.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!cronAuthorised(request)) return new Response("Not found", { status: 404 });
  const service = createSupabaseServiceClient();
  await service.rpc("outbox_enqueue_daily_summary");
  const result = await drainOutbox(50);
  return Response.json(result);
}
