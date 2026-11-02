"use client";

/** Records an outbound Respond click without delaying the visitor. */
export function trackRespond(opportunityId: string) {
  const body = JSON.stringify({ id: opportunityId, kind: "respond" });
  try {
    if (!navigator.sendBeacon?.("/api/track", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/track", { method: "POST", body, keepalive: true });
    }
  } catch {
    // Measurement never blocks responding.
  }
}
