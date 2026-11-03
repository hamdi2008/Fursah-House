"use client";

import { useEffect } from "react";
import type { TrackedPage } from "@/lib/track";

// Effects can run twice for one page load (development, fast re-renders): ignore an immediate repeat.
let last = { key: "", at: 0 };

/** Counts one page view each time a public founder, project or opportunity page is opened. */
export function ViewTracker({ kind, id }: { kind: TrackedPage; id: string }) {
  useEffect(() => {
    const key = `${kind}:${id}`;
    const now = Date.now();
    if (last.key === key && now - last.at < 2000) return;
    last = { key, at: now };
    void fetch("/api/track", {
      method: "POST",
      body: JSON.stringify({ type: kind, id, kind: "view" }),
      keepalive: true,
    }).catch(() => {});
  }, [kind, id]);
  return null;
}
