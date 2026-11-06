"use server";

import { redirect } from "next/navigation";
import { getWorkspace, type Workspace } from "@/lib/data/founder";
import { publishDraftImage } from "@/lib/media/images";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  filledLinks,
  type OpportunityFields,
  type ProfileFields,
  type ProjectFields,
} from "@/lib/validation";

// Every action re-reads the session; the SQL functions check ownership, versions and eligibility.

export type SaveResult =
  | { ok: true; version: number }
  | { ok: false; kind: "conflict"; currentVersion: number }
  | { ok: false; kind: "signed_out" | "error" | "too_long" };

type RpcError = { code?: string; message?: string } | null;

async function currentVersion(
  table: "founder_profile_drafts" | "project_drafts" | "opportunity_drafts",
  key: string,
  id: string,
) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from(table).select("version").eq(key, id).maybeSingle();
  return (data as { version: number } | null)?.version ?? 0;
}

async function toResult(
  data: { version: number }[] | null,
  error: RpcError,
  table: "founder_profile_drafts" | "project_drafts" | "opportunity_drafts",
  key: string,
  id: string,
): Promise<SaveResult> {
  if (!error && data?.[0]) return { ok: true, version: data[0].version };
  if (error?.code === "FH409")
    return { ok: false, kind: "conflict", currentVersion: await currentVersion(table, key, id) };
  if (error?.code === "FH401") return { ok: false, kind: "signed_out" };
  // A text over its length limit (the page shows which one); retrying can't help.
  if (error?.code === "23514") return { ok: false, kind: "too_long" };
  return { ok: false, kind: "error" };
}

export async function saveProfileDraft(version: number, f: ProfileFields): Promise<SaveResult> {
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, kind: "signed_out" };
  const { data, error } = await supabase.rpc("save_profile_draft", {
    p_expected_version: version,
    p_name: f.name,
    p_bio: f.bio,
    p_location: f.location,
    // Replaced by links; kept empty.
    p_website_url: "",
    p_social_url: "",
    p_links: filledLinks(f.links),
  });
  return toResult(data, error, "founder_profile_drafts", "founder_id", auth.user.id);
}

export async function saveProjectDraft(
  id: string,
  version: number,
  p: ProjectFields,
): Promise<SaveResult> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("save_project_draft", {
    p_project_id: id,
    p_expected_version: version,
    p_name: p.name,
    p_short_description: p.shortDescription,
    p_stage: p.stage,
    p_category: p.category,
    p_location: p.location,
    p_website_url: p.websiteUrl,
    p_about: p.about,
  });
  return toResult(data, error, "project_drafts", "project_id", id);
}

export async function saveOpportunityDraft(
  id: string,
  version: number,
  o: OpportunityFields,
): Promise<SaveResult> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("save_opportunity_draft", {
    p_opportunity_id: id,
    p_expected_version: version,
    p_project_id: (o.projectId || null) as string,
    p_title: o.title,
    p_category: o.category,
    p_what: o.what,
    p_involve: o.involve,
    p_gain: o.gain,
    p_compensation: o.compensation,
    p_location_type: o.locationType,
    p_location_text: o.locationText,
    p_deadline: (o.deadline || null) as string,
    p_response_type: o.responseType,
    p_response_destination: o.responseDestination,
    p_response_label: o.responseLabel,
  });
  return toResult(data, error, "opportunity_drafts", "opportunity_id", id);
}

export type PathResult =
  | { ok: true; project: Workspace["project"]; opportunity: Workspace["opportunity"] }
  | { ok: false };

export async function chooseOnboardingPath(
  path: "project" | "opportunity" | "both",
): Promise<PathResult> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("choose_onboarding_path", { p_path: path });
  if (error) return { ok: false };
  const ws = await getWorkspace();
  return { ok: true, project: ws.project, opportunity: ws.opportunity };
}

export async function recordStep(step: 1 | 2 | 3) {
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("set_onboarding_step", { p_step: step });
}

export type PublishResult = {
  ok: false;
  reason: "not_verified" | "incomplete" | "already" | "error";
  detail?: string;
};

/** Atomic first publication of the profile plus the onboarding project and/or opportunity. */
export async function publishFirst(): Promise<PublishResult> {
  const ws = await getWorkspace();
  if (ws.published) redirect("/onboarding/published");
  const path = ws.onboardingPath;
  const projectId = path === "project" || path === "both" ? (ws.project?.id ?? null) : null;
  const opportunityId =
    path === "opportunity" || path === "both" ? (ws.opportunity?.id ?? null) : null;

  const supabase = await createSupabaseServerClient();
  // Published images are served from the public bucket, so copy them there first (the
  // dashboard's publish actions do the same).
  const [{ data: pd }, { data: prj }] = await Promise.all([
    supabase
      .from("founder_profile_drafts")
      .select("photo_path")
      .eq("founder_id", ws.user.id)
      .single(),
    projectId
      ? supabase.from("project_drafts").select("logo_path").eq("project_id", projectId).single()
      : Promise.resolve({ data: null }),
  ]);
  for (const path of [pd?.photo_path ?? null, prj?.logo_path ?? null]) {
    if (!(await publishDraftImage(path))) return { ok: false, reason: "error", detail: "image" };
  }
  const { data, error } = await supabase.rpc("publish_first", {
    p_project_id: projectId as string,
    p_opportunity_id: opportunityId as string,
  });
  if (error) {
    if (error.message === "email_not_verified") return { ok: false, reason: "not_verified" };
    if (error.message === "already_published") redirect("/onboarding/published");
    if (error.code === "FH422") return { ok: false, reason: "incomplete", detail: error.message };
    if (error.code === "FH429") return { ok: false, reason: "error", detail: "rate_limited" };
    return { ok: false, reason: "error" };
  }
  redirect(data?.[0]?.held ? "/onboarding/published?held=1" : "/onboarding/published");
}
