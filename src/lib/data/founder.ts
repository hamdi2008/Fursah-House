import "server-only";
import { redirect } from "next/navigation";
import { signedDraftUrl } from "@/lib/media/images";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { opportunityFields, profileFields, projectFields } from "./mappers";
import type { OpportunityFields, ProfileFields, ProjectFields } from "@/lib/validation";

// Reads for the signed-in founder. RLS limits every query to the caller's own rows.

export type SessionUser = { id: string; email: string };

export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createSupabaseServerClient();
  // getUser() checks the session with Supabase Auth instead of trusting the cookie.
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  return { id: data.user.id, email: data.user.email ?? "" };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export type Draft<T> = { id: string; version: number; fields: T };

export type Workspace = {
  user: SessionUser;
  verified: boolean;
  published: boolean;
  founderSlug: string | null;
  avatarTone: number;
  onboardingStep: 1 | 2 | 3;
  onboardingPath: "project" | "opportunity" | "both" | null;
  profile: Draft<ProfileFields>;
  /** Signed preview URL of the draft profile photo. */
  photoUrl: string | null;
  /** Alternative response addresses this founder has confirmed. */
  verifiedEmails: string[];
  project: (Draft<ProjectFields> & { logoUrl: string | null }) | null;
  opportunity: Draft<OpportunityFields> | null;
  publishedProjectSlug: string | null;
  publishedOpportunitySlug: string | null;
};

export async function getWorkspace(): Promise<Workspace> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const { data: f, error } = await supabase.from("founders").select("*").eq("id", user.id).single();
  if (error || !f) throw new Error(`Could not load your account: ${error?.message ?? "missing"}`);

  const { data: pd } = await supabase
    .from("founder_profile_drafts")
    .select("*")
    .eq("founder_id", user.id)
    .single();
  if (!pd) throw new Error("Could not load your profile draft");

  let project: Workspace["project"] = null;
  let publishedProjectSlug: string | null = null;
  if (f.onboarding_project_id) {
    const { data: d } = await supabase
      .from("project_drafts")
      .select("*")
      .eq("project_id", f.onboarding_project_id)
      .single();
    if (d) {
      project = {
        id: d.project_id,
        version: d.version,
        fields: projectFields(d),
        logoUrl: await signedDraftUrl(d.logo_path),
      };
    }
    const { data: p } = await supabase
      .from("projects")
      .select("slug")
      .eq("id", f.onboarding_project_id)
      .single();
    publishedProjectSlug = p?.slug ?? null;
  }

  let opportunity: Workspace["opportunity"] = null;
  let publishedOpportunitySlug: string | null = null;
  if (f.onboarding_opportunity_id) {
    const { data: d } = await supabase
      .from("opportunity_drafts")
      .select("*")
      .eq("opportunity_id", f.onboarding_opportunity_id)
      .single();
    if (d) {
      opportunity = { id: d.opportunity_id, version: d.version, fields: opportunityFields(d) };
    }
    const { data: o } = await supabase
      .from("opportunities")
      .select("slug")
      .eq("id", f.onboarding_opportunity_id)
      .single();
    publishedOpportunitySlug = o?.slug ?? null;
  }

  return {
    user,
    verified: !!f.email_verified_at,
    published: !!f.first_published_at,
    founderSlug: f.slug,
    avatarTone: f.avatar_tone,
    onboardingStep: Math.min(3, Math.max(1, f.onboarding_step)) as 1 | 2 | 3,
    onboardingPath: (f.onboarding_path as Workspace["onboardingPath"]) ?? null,
    profile: { id: user.id, version: pd.version, fields: profileFields(pd) },
    photoUrl: await signedDraftUrl(pd.photo_path),
    verifiedEmails:
      ((await supabase.rpc("my_verified_response_emails")).data as string[] | null) ?? [],
    project,
    opportunity,
    publishedProjectSlug,
    publishedOpportunitySlug,
  };
}
