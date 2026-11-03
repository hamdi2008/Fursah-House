import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { connectionFingerprint, withinRateLimit } from "@/lib/safeguards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES = new Set(["founder", "project", "opportunity"]);

/**
 * Minimal measurement: a public page view, or an outbound Respond click on an opportunity.
 * Obvious bots and floods from one connection are dropped here; the database only counts public
 * pages and ignores the owner. Nothing about the visitor is stored beyond a one-way hash that
 * lets each visitor count once per page per day, deleted when the day ends. A Respond click is
 * not a confirmed contact.
 */
export async function POST(request: NextRequest) {
  if (BOT.test(request.headers.get("user-agent") ?? ""))
    return new NextResponse(null, { status: 204 });
  let body: { type?: unknown; id?: unknown; kind?: unknown } = {};
  try {
    body = JSON.parse(await request.text());
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const type = body.type ?? "opportunity";
  if (
    typeof type !== "string" ||
    !TYPES.has(type) ||
    typeof body.id !== "string" ||
    !UUID.test(body.id) ||
    (body.kind !== "view" && body.kind !== "respond") ||
    (body.kind === "respond" && type !== "opportunity")
  ) {
    return new NextResponse(null, { status: 400 });
  }
  // The fingerprint is already salted and changes daily; hashing it with the page means the
  // stored value can't be matched across pages.
  const fingerprint = await connectionFingerprint();
  if (!(await withinRateLimit("track", `${fingerprint}:${body.id}`)))
    return new NextResponse(null, { status: 204 });
  const visitor = createHash("sha256").update(`${fingerprint}:${type}:${body.id}`).digest("hex");

  const { data } = await (await createSupabaseServerClient()).auth.getUser();
  await createSupabaseServiceClient().rpc("record_page_event", {
    p_type: type,
    p_id: body.id,
    p_kind: body.kind,
    p_viewer: (data.user?.id ?? null) as string,
    p_visitor: visitor,
  });
  return new NextResponse(null, { status: 204 });
}
