"use client";

import { trackEvent } from "@/lib/analytics";

/**
 * Records an outbound Respond click without delaying the visitor: our own daily count, and (only
 * if the visitor allowed analytics) a GA4 event with how they respond, never where.
 */
export function trackRespond(opportunityId: string, method: "email" | "link") {
  trackEvent("respond_click", { method, content_type: "opportunity" });
  const body = JSON.stringify({ id: opportunityId, kind: "respond" });
  try {
    if (!navigator.sendBeacon?.("/api/track", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/track", { method: "POST", body, keepalive: true });
    }
  } catch {
    // Measurement never blocks responding.
  }
}
