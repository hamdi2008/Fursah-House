import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OpportunityDetailView } from "@/components/public/OpportunityDetailView";
import { firstSentence } from "@/lib/content";
import { publicEnv } from "@/lib/env";
import { getFounderById, getOpportunityBySlug, listOpenOpportunities } from "@/lib/data/public";

export async function generateMetadata({
  params,
}: PageProps<"/opportunities/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const o = await getOpportunityBySlug(slug);
  if (!o) return { title: "Page not found" };
  const description = firstSentence(o.what);
  return {
    title: o.title,
    description,
    alternates: { canonical: `/opportunities/${o.slug}` },
    openGraph: { title: `${o.title} · Fursah House`, description, url: `/opportunities/${o.slug}` },
  };
}

// Paused and Closed opportunities stay reachable here (with no Respond action).
export default async function OpportunityPage({ params }: PageProps<"/opportunities/[slug]">) {
  const { slug } = await params;
  const opportunity = await getOpportunityBySlug(slug);
  if (!opportunity) notFound();
  const [founder, others] = await Promise.all([
    getFounderById(opportunity.founderId),
    listOpenOpportunities({ founderId: opportunity.founderId }),
  ]);
  if (!founder) notFound();
  return (
    <OpportunityDetailView
      opportunity={opportunity}
      founder={founder}
      more={others.filter((o) => o.id !== opportunity.id).slice(0, 3)}
      siteUrl={publicEnv().siteUrl}
    />
  );
}
