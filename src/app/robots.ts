import type { MetadataRoute } from "next";
import { indexingAllowed } from "@/lib/seo";
import { publicEnv } from "@/lib/env";

// Until launch (ALLOW_INDEXING=true) nothing is crawlable. Private routes are always excluded,
// and they also send noindex; robots.txt is not access control.
export default function robots(): MetadataRoute.Robots {
  if (!indexingAllowed()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/dashboard",
        "/onboarding",
        "/admin",
        "/api/",
        "/auth/",
        "/join",
        "/login",
        "/forgot",
        "/reset",
        "/verify",
        "/verified",
        "/reconsider",
      ],
    },
    sitemap: `${publicEnv().siteUrl}/sitemap.xml`,
  };
}
