import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Scheduled routes accept only `Authorization: Bearer $CRON_SECRET` (as Vercel Cron sends). */
export function cronAuthorised(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return (
    !!secret &&
    given.length === expected.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(expected))
  );
}
