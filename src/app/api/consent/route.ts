import { NextResponse, type NextRequest } from "next/server";
import { CONSENT_COOKIE, CONSENT_MAX_AGE } from "@/lib/analytics";

/**
 * Saves the analytics choice as a cookie set by the server. Safari deletes cookies written by page
 * scripts after 7 days (24 hours after arriving from some social links), which brought the banner
 * back; a cookie from the server keeps its full lifetime. Readable by the page on purpose: it holds
 * only "granted" or "denied".
 */
export async function POST(request: NextRequest) {
  // Only this site's own pages may set it.
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if ((origin && origin !== request.nextUrl.origin) || (site && site !== "same-origin"))
    return new NextResponse(null, { status: 403 });
  let value: unknown;
  try {
    value = (JSON.parse(await request.text()) as { value?: unknown }).value;
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (value !== "granted" && value !== "denied") return new NextResponse(null, { status: 400 });
  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(CONSENT_COOKIE, value, {
    maxAge: CONSENT_MAX_AGE,
    path: "/",
    sameSite: "lax",
    // Behind Vercel's proxy the original scheme is in x-forwarded-proto.
    secure:
      request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https",
    httpOnly: false,
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
