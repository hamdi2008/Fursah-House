import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

// Only public pages, read from the public views. Filtered Explore URLs are not listed.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = publicEnv().siteUrl;
  const db = createSupabasePublicClient();
  const [f, p, o] = await Promise.all([
    db.from("public_founders").select("slug, first_published_at"),
    db.from("public_projects").select("slug, first_published_at"),
    db.from("public_opportunities").select("slug, first_published_at"),
  ]);
  const entries = (rows: { slug: string | null }[] | null, base: string) =>
    (rows ?? []).filter((r) => r.slug).map((r) => ({ url: `${site}/${base}/${r.slug}` }));
  return [
    { url: `${site}/` },
    { url: `${site}/privacy` },
    { url: `${site}/terms` },
    ...entries(f.data, "founders"),
    ...entries(p.data, "projects"),
    ...entries(o.data, "opportunities"),
  ];
}
