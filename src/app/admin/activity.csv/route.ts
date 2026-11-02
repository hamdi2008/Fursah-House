import { requireAdmin } from "@/lib/admin/auth";
import { toCsv } from "@/lib/admin/csv";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Full admin activity history as CSV (times in UTC). The export itself is recorded. */
export async function GET() {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("admin_activity")
    .select("*")
    .order("seq", { ascending: true })
    .limit(10000);
  if (error) return new Response("Export failed", { status: 500 });
  await supabase.rpc("admin_record_event", { p_action: "Exported activity" });
  const csv = toCsv(
    ["Time (UTC)", "Action", "Target type", "Target", "Reason", "Internal note", "Outcome"],
    (data ?? []).map((a) => [
      a.at,
      a.action,
      a.target_type,
      a.target_label,
      a.reason,
      a.internal_note,
      a.outcome,
    ]),
  );
  const day = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="fursah-house-admin-activity-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
