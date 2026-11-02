import type { Metadata } from "next";
import { NOINDEX } from "@/lib/seo";

// The admin area is never indexed and never cached; every request re-checks admin access.
export const metadata: Metadata = {
  title: { template: "%s · Fursah House Admin", default: "Fursah House Admin" },
  robots: NOINDEX,
};
export const dynamic = "force-dynamic";

export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return children;
}
