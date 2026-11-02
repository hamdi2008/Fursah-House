"use client";

import { useEffect } from "react";

/** Counts one view per opportunity per browser tab per day. */
export function ViewTracker({ opportunityId }: { opportunityId: string }) {
  useEffect(() => {
    const key = `fh-view-${opportunityId}-${new Date().toISOString().slice(0, 10)}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage may be unavailable; count anyway.
    }
    void fetch("/api/track", {
      method: "POST",
      body: JSON.stringify({ id: opportunityId, kind: "view" }),
      keepalive: true,
    }).catch(() => {});
  }, [opportunityId]);
  return null;
}
