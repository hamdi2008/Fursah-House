import { NextResponse, type NextRequest } from "next/server";
import { searchExplore } from "@/lib/data/explore";
import { parseExploreQuery } from "@/lib/explore";

// Public, read-only. Returns one page of Explore results from the public views.
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const query = parseExploreQuery(sp);
  const offset = Math.max(0, Math.min(10_000, Number(sp.get("offset")) || 0));
  try {
    const result = await searchExplore(query, offset);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
