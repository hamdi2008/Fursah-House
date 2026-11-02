import { NextResponse, type NextRequest } from "next/server";
import { connectionFingerprint, withinRateLimit } from "@/lib/safeguards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Minimal measurement: an opportunity page view or an outbound Respond click. Obvious bots and
 * floods from one connection are dropped here; the database only counts public opportunities and
 * ignores the owner. Nothing about the visitor is stored. A Respond click is not a confirmed contact.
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
  const fingerprint = await connectionFingerprint();
  if (!(await withinRateLimit("track", `${fingerprint}:${body.id}`)))
    return new NextResponse(null, { status: 204 });

  const { data } = await (await createSupabaseServerClient()).auth.getUser();
  await createSupabaseServiceClient().rpc("record_opportunity_event", {
    p_opportunity_id: body.id,
    p_kind: body.kind,
    p_viewer: (data.user?.id ?? null) as string,
  });
  return new NextResponse(null, { status: 204 });
}
