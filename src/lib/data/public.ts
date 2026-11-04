import "server-only";
import { cache } from "react";
import type { Category, Compensation, OpportunityStatus, Stage } from "@/lib/content";
import { storedLinks } from "@/lib/data/mappers";
import { publicMediaUrl } from "@/lib/media/urls";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { Database } from "@/lib/supabase/database.types";
import type { FounderLink } from "@/lib/validation";

// Every public read goes through the public_* views, which only contain eligible published
// revisions. Pages never query base tables.

type Views = Database["public"]["Views"];
type FounderRow = Views["public_founders"]["Row"];
type ProjectRow = Views["public_projects"]["Row"];
type OpportunityRow = Views["public_opportunities"]["Row"];

export type PublicFounder = {
  id: string;
  slug: string;
  name: string;
  bio: string;
  location: string;
  links: FounderLink[];
  avatarTone: number;
  photoUrl?: string | null;
};

export type PublicProject = {
  id: string;
  slug: string;
  founderId: string;
  founderSlug: string;
  name: string;
  shortDescription: string;
  stage: Stage;
  category: string;
  location: string;
  websiteUrl: string;
  about: string;
  logoUrl?: string | null;
};

export type PublicOpportunity = {
  id: string;
  slug: string;
  founderId: string;
  founderSlug: string;
  status: OpportunityStatus;
  title: string;
  category: Category;
  what: string;
  involve: string;
  gain: string;
  compensation: Compensation;
  locationType: "remote" | "in_person" | null;
  locationText: string;
  deadline: string | null;
  responseType: "email" | "link";
  /** Null unless the opportunity is open. */
  responseDestination: string | null;
  /** The founder's button text, or empty for the default. */
  responseLabel: string;
  project: {
    id: string;
    slug: string;
    name: string;
    stage: Stage;
    shortDescription: string;
  } | null;
};

export const founder = (r: FounderRow): PublicFounder => ({
  id: r.id!,
  slug: r.slug!,
  name: r.name!,
  bio: r.bio!,
  location: r.location ?? "",
  links: storedLinks(r),
  avatarTone: r.avatar_tone ?? 0,
  photoUrl: publicMediaUrl(r.photo_path),
});

export const project = (r: ProjectRow): PublicProject => ({
  id: r.id!,
  slug: r.slug!,
  founderId: r.founder_id!,
  founderSlug: r.founder_slug!,
  name: r.name!,
  shortDescription: r.short_description!,
  stage: r.stage as Stage,
  category: r.category ?? "",
  location: r.location ?? "",
  websiteUrl: r.website_url ?? "",
  about: r.about ?? "",
  logoUrl: publicMediaUrl(r.logo_path),
});

export const opportunity = (r: OpportunityRow): PublicOpportunity => ({
  id: r.id!,
  slug: r.slug!,
  founderId: r.founder_id!,
  founderSlug: r.founder_slug!,
  status: r.status as OpportunityStatus,
  title: r.title!,
  category: r.category as Category,
  what: r.what!,
  involve: r.involve!,
  gain: r.gain!,
  compensation: r.compensation as Compensation,
  locationType: (r.location_type as PublicOpportunity["locationType"]) ?? null,
  locationText: r.location_text ?? "",
  deadline: r.deadline,
  responseType: r.response_type as "email" | "link",
  responseDestination: r.response_destination,
  responseLabel: r.response_label ?? "",
  project: r.project_id
    ? {
        id: r.project_id,
        slug: r.project_slug!,
        name: r.project_name!,
        stage: r.project_stage as Stage,
        shortDescription: r.project_short_description ?? "",
      }
    : null,
});

export function check<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(`Public data query failed: ${result.error.message}`);
  return result.data as T;
}

export const getFounderBySlug = cache(async (slug: string) => {
  const db = createSupabasePublicClient();
  const row = check(await db.from("public_founders").select("*").eq("slug", slug).maybeSingle());
  return row ? founder(row) : null;
});

export async function getFounderById(id: string) {
  const db = createSupabasePublicClient();
  const row = check(await db.from("public_founders").select("*").eq("id", id).maybeSingle());
  return row ? founder(row) : null;
}

export const getProjectBySlug = cache(async (slug: string) => {
  const db = createSupabasePublicClient();
  const row = check(await db.from("public_projects").select("*").eq("slug", slug).maybeSingle());
  return row ? project(row) : null;
});

export const getOpportunityBySlug = cache(async (slug: string) => {
  const db = createSupabasePublicClient();
  const row = check(
    await db.from("public_opportunities").select("*").eq("slug", slug).maybeSingle(),
  );
  return row ? opportunity(row) : null;
});

export async function listFounderProjects(founderId: string) {
  const db = createSupabasePublicClient();
  const rows = check(
    await db
      .from("public_projects")
      .select("*")
      .eq("founder_id", founderId)
      .order("first_published_at"),
  );
  return rows.map(project);
}

/** Open opportunities only: Paused and Closed stay reachable by URL but are not listed. */
export async function listOpenOpportunities(
  filter: { founderId?: string; projectId?: string } = {},
) {
  const db = createSupabasePublicClient();
  let q = db.from("public_opportunities").select("*").eq("status", "open");
  if (filter.founderId) q = q.eq("founder_id", filter.founderId);
  if (filter.projectId) q = q.eq("project_id", filter.projectId);
  const rows = check(await q.order("first_published_at", { ascending: false }));
  return rows.map(opportunity);
}

export async function listFounders() {
  const db = createSupabasePublicClient();
  const rows = check(
    await db.from("public_founders").select("*").order("first_published_at", { ascending: false }),
  );
  return rows.map(founder);
}

export async function listProjects() {
  const db = createSupabasePublicClient();
  const rows = check(
    await db.from("public_projects").select("*").order("first_published_at", { ascending: false }),
  );
  return rows.map(project);
}

/** Founder names for cards, keyed by founder id. */
export async function founderNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, PublicFounder>();
  const db = createSupabasePublicClient();
  const rows = check(
    await db
      .from("public_founders")
      .select("*")
      .in("id", [...new Set(ids)]),
  );
  return new Map(rows.map((r) => [r.id!, founder(r)]));
}

/** Open-opportunity counts per project, for project cards. */
export async function openCountsByProject(projectIds: string[]) {
  const counts = new Map<string, number>();
  if (projectIds.length === 0) return counts;
  const db = createSupabasePublicClient();
  const rows = check(
    await db
      .from("public_opportunities")
      .select("project_id")
      .eq("status", "open")
      .in("project_id", projectIds),
  );
  for (const r of rows) counts.set(r.project_id!, (counts.get(r.project_id!) ?? 0) + 1);
  return counts;
}
