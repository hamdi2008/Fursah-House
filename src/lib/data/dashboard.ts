import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { signedDraftUrl } from "@/lib/media/images";
import { publicMediaUrl } from "@/lib/media/urls";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { OpportunityFields, ProfileFields, ProjectFields } from "@/lib/validation";
import { requireUser, type Draft, type SessionUser } from "./founder";
import {
  opportunityChanged,
  opportunityFields,
  profileChanged,
  profileFields,
  projectChanged,
  projectFields,
} from "./mappers";

// Everything the founder dashboard shows, read with the founder's own session (RLS).

export type Publication = "never" | "published" | "unpublished";
export type Held = null | "first" | "changes";
/** An admin removal or restriction in effect, and where the founder's request stands. */
export type Moderation = { decisionId: string; appealStatus: string | null } | null;

export type DashProfile = {
  draft: Draft<ProfileFields>;
  published: ProfileFields | null;
  changed: boolean;
  photoPath: string | null;
  photoUrl: string | null;
  /** The photo on the public profile (null if none or not published). */
  publishedPhotoUrl: string | null;
  /** "first": not public until reviewed; "changes": the live version stays while changes wait. */
  held: Held;
  /** D2: removed by an admin; the profile and every item are hidden until it's restored. */
  removed: Moderation;
};

export type DashProject = {
  id: string;
  slug: string | null;
  publication: Publication;
  draft: Draft<ProjectFields>;
  published: ProjectFields | null;
  changed: boolean;
  logoPath: string | null;
  logoUrl: string | null;
  held: Held;
  removed: Moderation;
  updatedAt: string;
};

export type DashOpportunity = {
  id: string;
  slug: string | null;
  publication: Publication;
  status: "open" | "paused" | "closed";
  draft: Draft<OpportunityFields>;
  published: OpportunityFields | null;
  changed: boolean;
  held: Held;
  removed: Moderation;
  updatedAt: string;
};

export type Dashboard = {
  user: SessionUser;
  verified: boolean;
  setupDone: boolean;
  onboardingStep: number;
  slug: string | null;
  avatarTone: number;
  presenceHidden: boolean;
  restricted: boolean;
  restriction: Moderation;
  deletionRequested: boolean;
  /** When a requested deletion becomes permanent (yyyy-mm-dd). */
  deletionDate: string | null;
  profile: DashProfile;
  projects: DashProject[];
  opportunities: DashOpportunity[];
  verifiedEmails: string[];
};

/** Cached per request so the layout and the page share one read. */
export const getDashboard = cache(async (): Promise<Dashboard> => {
  const user = await requireUser();
  const db = await createSupabaseServerClient();

  const [
    f,
    pd,
    projects,
    pDrafts,
    pRevs,
    opps,
    oDrafts,
    oRevs,
    emails,
    holds,
    moderation,
    deletion,
  ] = await Promise.all([
    db.from("founders").select("*").eq("id", user.id).single(),
    db.from("founder_profile_drafts").select("*").eq("founder_id", user.id).single(),
    db
      .from("projects")
      .select("*")
      .eq("founder_id", user.id)
      .order("created_at", { ascending: false }),
    db.from("project_drafts").select("*").eq("founder_id", user.id),
    db.from("project_revisions").select("*").eq("founder_id", user.id),
    db
      .from("opportunities")
      .select("*")
      .eq("founder_id", user.id)
      .order("created_at", { ascending: false }),
    db.from("opportunity_drafts").select("*").eq("founder_id", user.id),
    db.from("opportunity_revisions").select("*").eq("founder_id", user.id),
    db.rpc("my_verified_response_emails"),
    db.rpc("my_holds"),
    db.rpc("my_moderation"),
    db.rpc("my_deletion_date"),
  ]);
  if (f.error || !f.data || !pd.data) throw new Error("Could not load your dashboard");
  const founder = f.data;

  let pubProfile: ProfileFields | null = null;
  let pubPhoto: string | null = null;
  if (founder.published_profile_revision_id) {
    const { data } = await db
      .from("founder_profile_revisions")
      .select("*")
      .eq("id", founder.published_profile_revision_id)
      .single();
    if (data) {
      pubProfile = profileFields(data);
      pubPhoto = data.photo_path;
    }
  }

  const draftFields = profileFields(pd.data);
  const holdRows = (holds.data ?? []) as {
    target_type: string;
    target_id: string;
    revision_id: string;
  }[];
  const heldState = (type: string, id: string, publishedRevision: string | null): Held => {
    const h = holdRows.find((r) => r.target_type === type && r.target_id === id);
    if (!h) return null;
    return h.revision_id === publishedRevision ? "first" : "changes";
  };
  const modRows = moderation.data ?? [];
  const moderationOf = (
    type: string,
    id: string,
    action: "remove_content" | "restrict_account" = "remove_content",
  ): Moderation => {
    const m = modRows.find(
      (r) => r.target_type === type && r.target_id === id && r.action === action,
    );
    return m ? { decisionId: m.decision_id, appealStatus: m.appeal_status } : null;
  };
  const projectRevs = new Map((pRevs.data ?? []).map((r) => [r.id, r]));
  const projectDrafts = new Map((pDrafts.data ?? []).map((d) => [d.project_id, d]));
  const oppRevs = new Map((oRevs.data ?? []).map((r) => [r.id, r]));
  const oppDrafts = new Map((oDrafts.data ?? []).map((d) => [d.opportunity_id, d]));

  const dashProjects: DashProject[] = await Promise.all(
    (projects.data ?? []).map(async (p) => {
      const d = projectDrafts.get(p.id)!;
      const rev = p.published_revision_id ? projectRevs.get(p.published_revision_id) : undefined;
      const published = rev ? projectFields(rev) : null;
      const fields = projectFields(d);
      return {
        id: p.id,
        slug: p.slug,
        publication: p.publication as Publication,
        draft: { id: p.id, version: d.version, fields },
        published,
        changed: published
          ? projectChanged(fields, published, d.logo_path, rev?.logo_path ?? null)
          : false,
        logoPath: d.logo_path,
        logoUrl: d.logo_path
          ? ((await signedDraftUrl(d.logo_path)) ?? publicMediaUrl(d.logo_path))
          : null,
        held: heldState("project", p.id, p.published_revision_id),
        removed: moderationOf("project", p.id),
        updatedAt: d.updated_at,
      };
    }),
  );

  const dashOpps: DashOpportunity[] = (opps.data ?? []).map((o) => {
    const d = oppDrafts.get(o.id)!;
    const rev = o.published_revision_id ? oppRevs.get(o.published_revision_id) : undefined;
    const published = rev ? opportunityFields(rev) : null;
    const fields = opportunityFields(d);
    return {
      id: o.id,
      slug: o.slug,
      publication: o.publication as Publication,
      status: o.status as DashOpportunity["status"],
      draft: { id: o.id, version: d.version, fields },
      published,
      changed: published ? opportunityChanged(fields, published) : false,
      held: heldState("opportunity", o.id, o.published_revision_id),
      removed: moderationOf("opportunity", o.id),
      updatedAt: d.updated_at,
    };
  });

  return {
    user,
    verified: !!founder.email_verified_at,
    setupDone: !!founder.first_published_at,
    onboardingStep: founder.onboarding_step,
    slug: founder.slug,
    avatarTone: founder.avatar_tone,
    presenceHidden: founder.presence_hidden,
    restricted: founder.account_status !== "active",
    restriction: moderationOf("founder", user.id, "restrict_account"),
    deletionRequested: !!founder.deletion_requested_at,
    deletionDate: (deletion.data as string | null) ?? null,
    profile: {
      draft: { id: user.id, version: pd.data.version, fields: draftFields },
      published: pubProfile,
      changed: pubProfile
        ? profileChanged(draftFields, pubProfile, pd.data.photo_path, pubPhoto)
        : false,
      photoPath: pd.data.photo_path,
      photoUrl: await signedDraftUrl(pd.data.photo_path),
      publishedPhotoUrl: publicMediaUrl(pubPhoto),
      held: heldState("founder_profile", user.id, founder.published_profile_revision_id),
      removed: moderationOf("founder", user.id),
    },
    projects: dashProjects,
    opportunities: dashOpps,
    verifiedEmails: (emails.data as string[] | null) ?? [],
  };
});

/** For pages that need setup finished first (management pages after onboarding). */
export async function getDashboardAfterSetup() {
  const d = await getDashboard();
  if (!d.setupDone) redirect("/dashboard");
  return d;
}

/** One day of counts for one public page. `respondClicks` only applies to opportunities. */
export type StatRow = {
  type: "founder" | "project" | "opportunity";
  /** The founder's own id for their profile. */
  id: string;
  day: string;
  views: number;
  visitors: number;
  respondClicks: number;
};

export async function getStats(): Promise<StatRow[]> {
  const user = await requireUser();
  const db = await createSupabaseServerClient();
  // RLS limits both to this founder's pages (admins see everyone's, so filter explicitly).
  const [opps, pages] = await Promise.all([
    db
      .from("opportunity_daily_stats")
      .select("*, opportunities!inner(founder_id)")
      .eq("opportunities.founder_id", user.id),
    db.from("page_daily_stats").select("*").eq("founder_id", user.id),
  ]);
  return [
    ...(opps.data ?? []).map((r) => ({
      type: "opportunity" as const,
      id: r.opportunity_id,
      day: r.day,
      views: r.views,
      visitors: r.visitors,
      respondClicks: r.respond_clicks,
    })),
    ...(pages.data ?? []).map((r) => ({
      type: r.project_id ? ("project" as const) : ("founder" as const),
      id: r.project_id ?? r.founder_id,
      day: r.day,
      views: r.views,
      visitors: r.visitors,
      respondClicks: 0,
    })),
  ];
}

export type StatTotals = { views: number; visitors: number; respondClicks: number };

export function totals(rows: StatRow[]): StatTotals {
  return rows.reduce(
    (t, r) => ({
      views: t.views + r.views,
      visitors: t.visitors + r.visitors,
      respondClicks: t.respondClicks + r.respondClicks,
    }),
    { views: 0, visitors: 0, respondClicks: 0 },
  );
}

/** First day (UTC, YYYY-MM-DD) of the rolling 30-day Activity window. */
export function activityWindowStart(now = new Date()): string {
  return new Date(now.getTime() - 29 * 86_400_000).toISOString().slice(0, 10);
}
