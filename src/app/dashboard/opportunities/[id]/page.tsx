import { notFound } from "next/navigation";
import { OpportunityEditor } from "@/components/dashboard/Editors";
import { getDashboardAfterSetup } from "@/lib/data/dashboard";
import { allowedEmails } from "@/lib/dashboardItems";
import { editorCommon } from "@/lib/dashboardCommon";
import { publicEnv } from "@/lib/env";

export const metadata = { title: "Edit opportunity" };

export default async function OpportunityEditPage({
  params,
}: PageProps<"/dashboard/opportunities/[id]">) {
  const { id } = await params;
  const d = await getDashboardAfterSetup();
  const opportunity = d.opportunities.find((o) => o.id === id);
  if (!opportunity) notFound();
  return (
    <OpportunityEditor
      key={opportunity.id}
      common={editorCommon(d, publicEnv().siteUrl)}
      opportunity={opportunity}
      projects={d.projects.map((p) => ({
        id: p.id,
        name: p.draft.fields.name.trim() || "Untitled business or project",
        live: p.publication === "published",
        stage: p.draft.fields.stage,
        shortDescription: p.draft.fields.shortDescription,
      }))}
      accountEmail={d.user.email}
      allowedEmails={allowedEmails(d)}
    />
  );
}
