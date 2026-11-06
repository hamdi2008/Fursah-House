import { notFound } from "next/navigation";
import { ProjectEditor } from "@/components/dashboard/Editors";
import { getDashboardAfterSetup } from "@/lib/data/dashboard";
import { opportunityTitle } from "@/lib/dashboardItems";
import { editorCommon } from "@/lib/dashboardCommon";
import { publicEnv } from "@/lib/env";

export const metadata = { title: "Edit business or project" };

export default async function ProjectEditPage({ params }: PageProps<"/dashboard/projects/[id]">) {
  const { id } = await params;
  const d = await getDashboardAfterSetup();
  // RLS means another founder's project simply isn't in this list.
  const project = d.projects.find((p) => p.id === id);
  if (!project) notFound();
  const linked = d.opportunities
    .filter((o) => o.draft.fields.projectId === id && o.publication !== "never")
    .map((o) => ({
      id: o.id,
      title: opportunityTitle(o),
      status: o.publication === "published" ? o.status : "not public",
    }));
  return (
    <ProjectEditor
      key={project.id}
      common={editorCommon(d, publicEnv().siteUrl)}
      project={project}
      linked={linked}
      liveOpps={d.opportunities.filter(
        (o) =>
          o.published?.projectId === id &&
          o.publication === "published" &&
          o.status === "open" &&
          o.held !== "first" &&
          !o.removed,
      )}
    />
  );
}
