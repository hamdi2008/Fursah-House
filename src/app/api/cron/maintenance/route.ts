import { cronAuthorised } from "@/lib/cron";
import { drainOutbox } from "@/lib/email/outbox";
import { purgeDueAccounts, runRetention } from "@/lib/maintenance";

// Daily: permanent deletion of accounts past their grace period, then retention, then the
// resulting emails (deletion confirmations).
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!cronAuthorised(request)) return new Response("Not found", { status: 404 });
  const deletions = await purgeDueAccounts();
  const retention = await runRetention();
  const email = await drainOutbox(50);
  return Response.json({ deletions, retention, email });
}
