import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FounderProfileView } from "@/components/public/FounderProfileView";
import { JsonLd } from "@/components/seo/JsonLd";
import { publicEnv } from "@/lib/env";
import {
  getFounderBySlug,
  listFounderProjects,
  listOpenOpportunities,
  openCountsByProject,
} from "@/lib/data/public";

export async function generateMetadata({
  params,
}: PageProps<"/founders/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const f = await getFounderBySlug(slug);
  if (!f) return { title: "Page not found" };
  return {
    title: f.name,
    description: f.bio,
    alternates: { canonical: `/founders/${f.slug}` },
    openGraph: {
      title: `${f.name} · Fursah House`,
      description: f.bio,
      url: `/founders/${f.slug}`,
      type: "profile",
    },
  };
}

export default async function FounderPage({ params }: PageProps<"/founders/[slug]">) {
  const { slug } = await params;
  const founder = await getFounderBySlug(slug);
  if (!founder) notFound();
  const [opportunities, projects] = await Promise.all([
    listOpenOpportunities({ founderId: founder.id }),
    listFounderProjects(founder.id),
  ]);
  const openCounts = await openCountsByProject(projects.map((p) => p.id));
  const site = publicEnv().siteUrl;
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          url: `${site}/founders/${founder.slug}`,
          mainEntity: {
            "@type": "Person",
            name: founder.name,
            description: founder.bio,
            ...(founder.location && { homeLocation: { "@type": "Place", name: founder.location } }),
            ...(founder.photoUrl && { image: founder.photoUrl }),
            ...(founder.links.length > 0 && { sameAs: founder.links.map((l) => l.url) }),
          },
        }}
      />
      <FounderProfileView
        founder={founder}
        opportunities={opportunities}
        projects={projects}
        openCounts={openCounts}
        siteUrl={site}
      />
    </>
  );
}
