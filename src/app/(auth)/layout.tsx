import type { Metadata } from "next";
import { NOINDEX } from "@/lib/seo";

// Account pages are never indexed, whatever the site-wide setting.
export const metadata: Metadata = { robots: NOINDEX };

export default function PrivateLayout({ children }: { children: React.ReactNode }) {
  return children;
}
