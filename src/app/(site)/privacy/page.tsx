import type { Metadata } from "next";
import { LegalPlaceholder } from "@/components/public/LegalPlaceholder";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = { title: "Privacy Policy", robots: NOINDEX };

export default function Page() {
  return <LegalPlaceholder title="Privacy Policy" />;
}
