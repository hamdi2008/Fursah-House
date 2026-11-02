import type { Metadata } from "next";
import { LegalPlaceholder } from "@/components/public/LegalPlaceholder";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = { title: "Terms of Use", robots: NOINDEX };

export default function Page() {
  return <LegalPlaceholder title="Terms of Use" />;
}
