import type { NextConfig } from "next";

// Basic hardening for every response. HTTPS and HSTS come from the hosting platform.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
];

// Cache Components is off on purpose: public pages render per request so hidden content
// disappears immediately and missing or non-public pages return a real 404 status.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Image uploads go through a Server Action; the default 1 MB limit rejected phone photos
  // before our own checks could answer. Browsers shrink photos first (prepareImage.ts). 4 MB
  // (4,194,304 bytes) stays below Vercel's 4.5 MB request limit, which can't be raised.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The service worker must never be cached, so new deploys reach installed apps promptly.
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
      { source: "/offline.html", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
    ];
  },
};

export default nextConfig;
