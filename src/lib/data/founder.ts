import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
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
  project: Draft<ProjectFields> | null;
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
        fields: {
          name: d.name,
          shortDescription: d.short_description,
          stage: d.stage ?? "",
          category: d.category,
          location: d.location,
          websiteUrl: d.website_url,
          about: d.about,
        },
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
      opportunity = {
        id: d.opportunity_id,
        version: d.version,
        fields: {
          projectId: d.project_id ?? "",
          title: d.title,
          category: d.category ?? "",
          what: d.what,
          involve: d.involve,
          gain: d.gain,
          compensation: d.compensation ?? "",
          locationType: d.location_type ?? "",
          locationText: d.location_text,
          deadline: d.deadline ?? "",
          responseType: d.response_type === "link" ? "link" : "email",
          responseDestination: d.response_destination,
        },
      };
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
    profile: {
      id: user.id,
      version: pd.version,
      fields: {
        name: pd.name,
        bio: pd.bio,
        location: pd.location,
        websiteUrl: pd.website_url,
        socialUrl: pd.social_url,
      },
    },
    project,
    opportunity,
    publishedProjectSlug,
    publishedOpportunitySlug,
  };
}
