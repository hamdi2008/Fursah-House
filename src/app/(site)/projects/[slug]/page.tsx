import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectDetailView } from "@/components/public/ProjectDetailView";
import { publicEnv } from "@/lib/env";
import { getFounderById, getProjectBySlug, listOpenOpportunities } from "@/lib/data/public";

export async function generateMetadata({
  params,
}: PageProps<"/projects/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProjectBySlug(slug);
  if (!p) return { title: "Page not found" };
  return {
    title: p.name,
    description: p.shortDescription,
    alternates: { canonical: `/projects/${p.slug}` },
    openGraph: {
      title: `${p.name} · Fursah House`,
      description: p.shortDescription,
      url: `/projects/${p.slug}`,
    },
  };
}

export default async function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const [founder, opportunities] = await Promise.all([
    getFounderById(project.founderId),
    listOpenOpportunities({ projectId: project.id }),
  ]);
  if (!founder) notFound();
  return (
    <ProjectDetailView
      project={project}
      founder={founder}
      opportunities={opportunities}
      siteUrl={publicEnv().siteUrl}
    />
  );
}
