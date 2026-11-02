import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Minimal measurement: an opportunity page view or an outbound Respond click. The database only
 * counts public opportunities and ignores the owner's own visits; obvious bots are dropped here.
 * Nothing about the visitor is stored. A Respond click is not a confirmed contact.
 */
export async function POST(request: NextRequest) {
  if (BOT.test(request.headers.get("user-agent") ?? ""))
    return new NextResponse(null, { status: 204 });
  let body: { id?: unknown; kind?: unknown } = {};
  try {
    body = JSON.parse(await request.text());
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (
    typeof body.id !== "string" ||
    !UUID.test(body.id) ||
    (body.kind !== "view" && body.kind !== "respond")
  ) {
    return new NextResponse(null, { status: 400 });
  }
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("record_opportunity_event", { p_opportunity_id: body.id, p_kind: body.kind });
  return new NextResponse(null, { status: 204 });
}
