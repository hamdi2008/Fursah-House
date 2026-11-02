import type { Metadata } from "next";
import { submitAppealSignedIn } from "@/app/(auth)/reconsider/actions";
import { Reconsider } from "@/components/appeals/Reconsider";
import authStyles from "@/components/auth/AuthShell.module.css";
import type { AppealView } from "@/lib/appeals/view";
import { requireUser } from "@/lib/data/founder";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Request reconsideration" };

// The same request as the emailed link, for the signed-in founder; it never expires.
export default async function DashboardReconsiderPage({
  params,
}: PageProps<"/dashboard/reconsider/[decisionId]">) {
  await requireUser();
  const { decisionId } = await params;
  const supabase = await createSupabaseServerClient();
  const valid = /^[0-9a-f-]{36}$/.test(decisionId);
  const { data } = valid
    ? await supabase.rpc("my_appeal_view", { p_decision: decisionId })
    : { data: null };
  return (
    <div className={authStyles.grid}>
      <section className={authStyles.card}>
        <Reconsider
          view={(data as AppealView | null) ?? null}
          submit={submitAppealSignedIn.bind(null, decisionId)}
          signedIn
        />
      </section>
    </div>
  );
}
