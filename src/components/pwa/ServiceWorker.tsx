"use client";

import { useEffect } from "react";

/**
 * Registers public/sw.js in production builds only, so local development never serves stale
 * files. `updateViaCache: "none"` makes the browser check for a new worker on every visit.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => undefined); // The site works the same without it.
  }, []);
  return null;
}
