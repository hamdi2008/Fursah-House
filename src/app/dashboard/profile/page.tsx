import { ProfileEditor } from "@/components/dashboard/Editors";
import { getDashboardAfterSetup } from "@/lib/data/dashboard";
import { editorCommon } from "@/lib/dashboardCommon";
import { publicEnv } from "@/lib/env";

export const metadata = { title: "My Profile" };

export default async function ProfilePage() {
  const d = await getDashboardAfterSetup();
  return (
    <ProfileEditor
      common={editorCommon(d, publicEnv().siteUrl)}
      profile={d.profile}
      liveOpps={d.opportunities.filter((o) => o.publication === "published")}
      liveProjects={d.projects.filter((p) => p.publication === "published")}
    />
  );
}
