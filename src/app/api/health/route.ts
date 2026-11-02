import { createSupabasePublicClient } from "@/lib/supabase/public";

// For uptime monitoring: 200 when the app can read public data, 503 otherwise. No details.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { error } = await createSupabasePublicClient()
      .from("public_founders")
      .select("id", { head: true, count: "exact" })
      .limit(1);
    return Response.json(
      { ok: !error },
      { status: error ? 503 : 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
