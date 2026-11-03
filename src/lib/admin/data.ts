import "server-only";
import { cache } from "react";
import type { OpportunityStatus } from "@/lib/content";
import { publicMediaUrl } from "@/lib/media/urls";
import type { Tables } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdmin } from "./auth";
import {
  founderVisibility,
  heldKind,
  itemVisibility,
  type Held,
  type Visibility,
} from "./visibility";

// Reads for the admin area, made with the admin's own session: RLS admin policies (MFA only)
// decide what comes back. Draft content is never readable; draft titles come from a function.
// The MVP loads the whole (small) dataset per request and derives every view from it.

export type ReportRow = Tables<"reports">;
export type HoldRow = Tables<"publishing_holds">;
export type DecisionRow = Tables<"moderation_decisions">;
export type ActivityRow = Tables<"admin_activity">;
export type AppealRow = Tables<"appeals">;
type Kind = "founder" | "project" | "opportunity";

export type AdminFounder = {
  id: string;
  name: string;
  email: string;
  slug: string | null;
  avatarTone: number;
  restricted: boolean;
  profileRemoved: boolean;
  verified: boolean;
  presenceHidden: boolean;
  deletionRequested: boolean;
  createdAt: string;
  lastSignInAt: string | null;
  profile: Tables<"founder_profile_revisions"> | null;
  heldProfile: Tables<"founder_profile_revisions"> | null;
  held: Held;
  visibility: Visibility;
  publishedProjects: number;
  publishedOpportunities: number;
  openReports: number;
  isAdmin: boolean;
};

export type AdminProject = {
  kind: "project";
  id: string;
  name: string;
  founderId: string;
  founderName: string;
  slug: string | null;
  founderSlug: string | null;
  publication: string;
  removed: boolean;
  held: Held;
  visibility: Visibility;
  live: Tables<"project_revisions"> | null;
  heldRevision: Tables<"project_revisions"> | null;
  logoUrl: string | null;
  updatedAt: string;
  linkedOpportunities: number;
  openReports: number;
};

export type AdminOpportunity = {
  kind: "opportunity";
  id: string;
  name: string;
  founderId: string;
  founderName: string;
  slug: string | null;
  founderSlug: string | null;
  status: OpportunityStatus;
  publication: string;
  removed: boolean;
  held: Held;
  visibility: Visibility;
  live: Tables<"opportunity_revisions"> | null;
  heldRevision: Tables<"opportunity_revisions"> | null;
  projectName: string | null;
  projectId: string | null;
  updatedAt: string;
  openReports: number;
};

const OPEN_REPORT = new Set(["new", "in_review"]);

const loadAll = cache(async () => {
  const admin = await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const all = await Promise.all([
    supabase.from("founders").select("*"),
    supabase.from("founder_profile_revisions").select("*"),
    supabase.from("projects").select("*"),
    supabase.from("project_revisions").select("*"),
    supabase.from("opportunities").select("*"),
    supabase.from("opportunity_revisions").select("*"),
    supabase.from("moderation_state").select("*"),
    supabase.from("publishing_holds").select("*").eq("status", "active"),
    supabase.from("reports").select("*").order("created_at", { ascending: false }),
    supabase.from("public_founders").select("id"),
    supabase.from("public_projects").select("id"),
    supabase.from("public_opportunities").select("id"),
    supabase.rpc("admin_founder_accounts"),
    supabase.rpc("admin_draft_titles"),
    supabase.from("appeals").select("*").order("created_at", { ascending: false }),
  ] as const);
  const failed = all.find((r) => r.error);
  if (failed?.error) throw new Error(`Admin data failed to load: ${failed.error.message}`);
  const [
    founders,
    profileRevs,
    projects,
    projectRevs,
    opps,
    oppRevs,
    modState,
    holds,
    reports,
    pubFounders,
    pubProjects,
    pubOpps,
    accounts,
    drafts,
    appeals,
  ] = all.map((r) => r.data ?? []) as [
    Tables<"founders">[],
    Tables<"founder_profile_revisions">[],
    Tables<"projects">[],
    Tables<"project_revisions">[],
    Tables<"opportunities">[],
    Tables<"opportunity_revisions">[],
    Tables<"moderation_state">[],
    HoldRow[],
    ReportRow[],
    { id: string }[],
    { id: string }[],
    { id: string }[],
    { id: string; email: string; created_at: string; last_sign_in_at: string | null }[],
    { kind: string; id: string; founder_id: string; title: string; updated_at: string }[],
    AppealRow[],
  ];

  // What each reconsideration request is about (removal of a profile/item, or a restriction).
  const decisionIds = [...new Set(appeals.map((a) => a.decision_id))];
  const { data: appealDecisions } = decisionIds.length
    ? await supabase.from("moderation_decisions").select("id, action").in("id", decisionIds)
    : { data: [] as { id: string; action: string }[] };
  const decisionAction = new Map((appealDecisions ?? []).map((d) => [d.id, d.action]));

  const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));
  const profileRev = byId(profileRevs);
  const projectRev = byId(projectRevs);
  const oppRev = byId(oppRevs);
  const account = byId(accounts);
  const draftTitle = new Map(drafts.map((d) => [`${d.kind}:${d.id}`, d.title]));
  const removed = new Set(
    modState.filter((m) => m.removed).map((m) => `${m.target_type}:${m.target_id}`),
  );
  const hold = new Map(holds.map((h) => [`${h.target_type}:${h.target_id}`, h]));
  const isPublic = new Set([
    ...pubFounders.map((r) => `founder:${r.id}`),
    ...pubProjects.map((r) => `project:${r.id}`),
    ...pubOpps.map((r) => `opportunity:${r.id}`),
  ]);
  const openReports = new Map<string, number>();
  const openReportsByFounder = new Map<string, number>();
  for (const r of reports.filter((r) => OPEN_REPORT.has(r.status))) {
    const k = `${r.target_type}:${r.target_id}`;
    openReports.set(k, (openReports.get(k) ?? 0) + 1);
    // Reports outlive deleted accounts (founder_id becomes null).
    if (r.founder_id)
      openReportsByFounder.set(r.founder_id, (openReportsByFounder.get(r.founder_id) ?? 0) + 1);
  }
  const adminIds = new Set(
    accounts.filter((a) => a.id === admin.id).map((a) => a.id), // only the signed-in admin is known
  );

  const founderName = (f: Tables<"founders">) =>
    (f.published_profile_revision_id && profileRev.get(f.published_profile_revision_id)?.name) ||
    draftTitle.get(`founder:${f.id}`) ||
    account.get(f.id)?.email ||
    "Unnamed founder";
  const founderById = byId(founders);

  const projectList: AdminProject[] = projects.map((p) => {
    const f = founderById.get(p.founder_id)!;
    const h = hold.get(`project:${p.id}`);
    const held = heldKind(h?.revision_id, p.published_revision_id);
    const live = p.published_revision_id ? (projectRev.get(p.published_revision_id) ?? null) : null;
    const isRemoved = removed.has(`project:${p.id}`);
    return {
      kind: "project",
      id: p.id,
      name: live?.name || draftTitle.get(`project:${p.id}`) || "Untitled project",
      founderId: f.id,
      founderName: founderName(f),
      slug: p.slug,
      founderSlug: f.slug,
      publication: p.publication,
      removed: isRemoved,
      held,
      visibility: itemVisibility({
        publication: p.publication,
        removed: isRemoved,
        held,
        isPublic: isPublic.has(`project:${p.id}`),
        founder: founderState(f, removed),
      }),
      live: held === "first" ? null : live,
      heldRevision: h ? (projectRev.get(h.revision_id) ?? null) : null,
      logoUrl: live?.logo_path ? publicMediaUrl(live.logo_path) : null,
      updatedAt: p.updated_at,
      linkedOpportunities: 0,
      openReports: openReports.get(`project:${p.id}`) ?? 0,
    };
  });
  const projectById = byId(projectList);

  const oppList: AdminOpportunity[] = opps.map((o) => {
    const f = founderById.get(o.founder_id)!;
    const h = hold.get(`opportunity:${o.id}`);
    const held = heldKind(h?.revision_id, o.published_revision_id);
    const live = o.published_revision_id ? (oppRev.get(o.published_revision_id) ?? null) : null;
    const isRemoved = removed.has(`opportunity:${o.id}`);
    const project = live?.project_id ? projectById.get(live.project_id) : undefined;
    if (project && o.publication === "published" && !isRemoved) project.linkedOpportunities++;
    return {
      kind: "opportunity",
      id: o.id,
      name: live?.title || draftTitle.get(`opportunity:${o.id}`) || "Untitled opportunity",
      founderId: f.id,
      founderName: founderName(f),
      slug: o.slug,
      founderSlug: f.slug,
      status: o.status as OpportunityStatus,
      publication: o.publication,
      removed: isRemoved,
      held,
      visibility: itemVisibility({
        publication: o.publication,
        removed: isRemoved,
        held,
        isPublic: isPublic.has(`opportunity:${o.id}`),
        status: o.status as OpportunityStatus,
        founder: founderState(f, removed),
      }),
      live: held === "first" ? null : live,
      heldRevision: h ? (oppRev.get(h.revision_id) ?? null) : null,
      projectName: project?.name ?? null,
      projectId: project?.id ?? null,
      updatedAt: o.updated_at,
      openReports: openReports.get(`opportunity:${o.id}`) ?? 0,
    };
  });

  const founderList: AdminFounder[] = founders.map((f) => {
    const h = hold.get(`founder_profile:${f.id}`);
    const held = heldKind(h?.revision_id, f.published_profile_revision_id);
    const profile = f.published_profile_revision_id
      ? (profileRev.get(f.published_profile_revision_id) ?? null)
      : null;
    const mine = (rows: { founderId: string; visibility: Visibility }[]) =>
      rows.filter((r) => r.founderId === f.id && r.visibility.tone === "public").length;
    return {
      id: f.id,
      name: founderName(f),
      email: account.get(f.id)?.email ?? "",
      slug: f.slug,
      avatarTone: f.avatar_tone,
      restricted: f.account_status === "restricted",
      profileRemoved: removed.has(`founder:${f.id}`),
      verified: !!f.email_verified_at,
      presenceHidden: f.presence_hidden,
      deletionRequested: !!f.deletion_requested_at,
      createdAt: f.created_at,
      lastSignInAt: account.get(f.id)?.last_sign_in_at ?? null,
      profile: held === "first" ? null : profile,
      heldProfile: h ? (profileRev.get(h.revision_id) ?? null) : null,
      held,
      visibility: founderVisibility({
        hasProfile: !!profile,
        held,
        isPublic: isPublic.has(`founder:${f.id}`),
        founder: founderState(f, removed),
      }),
      publishedProjects: mine(projectList),
      publishedOpportunities: mine(oppList),
      openReports: openReportsByFounder.get(f.id) ?? 0,
      isAdmin: adminIds.has(f.id),
    };
  });

  return {
    admin,
    founders: founderList.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    projects: projectList.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    opportunities: oppList.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    holds,
    reports,
    appeals,
    decisionAction,
  };
});

function founderState(f: Tables<"founders">, removed: Set<string>) {
  return {
    restricted: f.account_status === "restricted",
    profileRemoved: removed.has(`founder:${f.id}`),
    presenceHidden: f.presence_hidden,
    deletionRequested: !!f.deletion_requested_at,
  };
}

export type AdminData = Awaited<ReturnType<typeof loadAll>>;
export const getAdminData = loadAll;

/** The display name of whatever a report or hold is about. */
export function targetLabel(data: AdminData, type: string, id: string) {
  const list =
    type === "project"
      ? data.projects
      : type === "opportunity"
        ? data.opportunities
        : data.founders;
  return list.find((x: { id: string }) => x.id === id)?.name ?? "Deleted content";
}

export function targetHref(type: string, id: string) {
  const kind = type === "founder_profile" ? "founder" : (type as Kind);
  return `/admin/${kind === "founder" ? "founders" : kind === "project" ? "projects" : "opportunities"}/${id}`;
}

export const getMetrics = cache(async () => {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_metrics");
  if (error) throw new Error(error.message);
  return data as Record<string, number>;
});

export const OPEN_APPEAL = new Set(["received", "under_review"]);

/** Counts for the sidebar badge: open reports, held items and open reconsideration requests. */
export async function needsActionCount() {
  const data = await getAdminData();
  return (
    data.reports.filter((r) => OPEN_REPORT.has(r.status)).length +
    data.holds.length +
    data.appeals.filter((a) => OPEN_APPEAL.has(a.status)).length
  );
}

export async function getDecision(id: string) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("moderation_decisions").select("*").eq("id", id).single();
  return data;
}

/** Is this decision still the newest on its axis with its effect applied? (Reversal guard.) */
export async function decisionInEffect(data: AdminData, d: DecisionRow) {
  if (d.action === "remove_content") {
    const stillRemoved =
      d.target_type === "founder"
        ? data.founders.find((f) => f.id === d.target_id)?.profileRemoved
        : [...data.projects, ...data.opportunities].find((i) => i.id === d.target_id)?.removed;
    if (!stillRemoved) return false;
  }
  const newer = (await getDecisions(d.target_type, d.target_id)).find(
    (x) =>
      x.seq > d.seq &&
      (d.action === "remove_content"
        ? x.action === "restore_content" || x.action === "remove_content"
        : x.action === "reinstate_account" || x.action === "restrict_account"),
  );
  if (newer) return false;
  if (d.action === "restrict_account")
    return !!data.founders.find((f) => f.id === d.target_id)?.restricted;
  return true;
}

export async function getAppealEvents(appealId: string) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("appeal_events")
    .select("*")
    .eq("appeal_id", appealId)
    .order("at", { ascending: false });
  return data ?? [];
}

export async function getDecisions(type: string, id: string) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("moderation_decisions")
    .select("*")
    .eq("target_type", type)
    .eq("target_id", id)
    .order("seq", { ascending: false });
  return data ?? [];
}

export async function getReportEvents(reportId: string) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("report_events")
    .select("*")
    .eq("report_id", reportId)
    .order("at", { ascending: false });
  return data ?? [];
}

export async function getActivity(limit = 200) {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("admin_activity")
    .select("*")
    .order("seq", { ascending: false })
    .limit(limit);
  return data ?? [];
}

export async function getSettings() {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_settings");
  if (error || !data?.[0]) throw new Error(error?.message ?? "Settings missing");
  return data[0];
}

export async function getRegistration() {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const [mode, invitations] = await Promise.all([
    supabase.rpc("admin_registration"),
    supabase.rpc("admin_invitations"),
  ]);
  if (mode.error || invitations.error) throw new Error((mode.error ?? invitations.error)!.message);
  return { open: mode.data === "open", invitations: invitations.data ?? [] };
}
