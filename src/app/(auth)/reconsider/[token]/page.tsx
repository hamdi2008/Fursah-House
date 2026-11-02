import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { Reconsider } from "@/components/appeals/Reconsider";
import { appealSecret, verifyAppealToken } from "@/lib/appeals/link";
import type { AppealView } from "@/lib/appeals/view";
import { getSessionUser } from "@/lib/data/founder";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { submitAppealViaLink } from "../actions";

export const metadata: Metadata = { title: "Request reconsideration", referrer: "no-referrer" };

// Opened from the link in a removal or restriction email. The signature is checked on the
// server before anything about the decision is read.
export default async function ReconsiderLinkPage({ params }: PageProps<"/reconsider/[token]">) {
  const { token } = await params;
  const check = verifyAppealToken(decodeURIComponent(token), appealSecret());
  let view: AppealView | null = null;
  if (check.ok) {
    const { data } = await createSupabaseServiceClient().rpc("link_appeal_view", {
      p_decision: check.decisionId,
    });
    view = (data as AppealView | null) ?? null;
  }
  return (
    <AuthShell>
      <Reconsider
        view={view}
        submit={submitAppealViaLink.bind(null, decodeURIComponent(token))}
        signedIn={!!(await getSessionUser())}
      />
    </AuthShell>
  );
}
