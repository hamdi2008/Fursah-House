import "server-only";
import { PAGE_SIZE, type ExploreQuery } from "@/lib/explore";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import {
  check,
  founder,
  opportunity,
  project,
  type PublicFounder,
  type PublicOpportunity,
  type PublicProject,
} from "./public";

export type OpportunityItem = {
  kind: "opportunity";
  opportunity: PublicOpportunity;
  founderName: string;
  founderTone: number;
};
export type FounderItem = {
  kind: "founder";
  founder: PublicFounder;
  projects: string[];
  openCount: number;
};
export type ProjectItem = {
  kind: "project";
  project: PublicProject;
  founderName: string;
  founderTone: number;
  openCount: number;
};
export type ExploreItem = OpportunityItem | FounderItem | ProjectItem;

export type ExploreResult = {
  items: ExploreItem[];
  total: number;
  /** Options for the tab's select filter (founder locations or project categories). */
  options: string[];
};

/** Escapes LIKE wildcards so search text matches literally. */
function likePattern(q: string) {
  const cleaned = q
    .trim()
    .toLowerCase()
    .replace(/[\\%_*]/g, (c) => (c === "*" ? " " : `\\${c}`));
  return `%${cleaned}%`;
}

/** A case-insensitive exact match for ilike (wildcards escaped). */
function exactPattern(value: string) {
  return value.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Distinct values ignoring case and spacing, keeping the first spelling, sorted. */
function distinctText(values: string[]) {
  const seen = new Map<string, string>();
  for (const v of values) {
    const t = v.trim();
    if (t && !seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

async function openCounts(column: "project_id" | "founder_id", ids: string[]) {
  const counts = new Map<string, number>();
  if (ids.length === 0) return counts;
  const db = createSupabasePublicClient();
  const rows = check(
    await db.from("public_opportunities").select(column).eq("status", "open").in(column, ids),
  );
  for (const r of rows as Record<string, string>[])
    counts.set(r[column], (counts.get(r[column]) ?? 0) + 1);
  return counts;
}

/** One page of Explore results. Every query reads the public views only. */
export async function searchExplore(
  q: ExploreQuery,
  offset = 0,
  limit = PAGE_SIZE,
): Promise<ExploreResult> {
  const db = createSupabasePublicClient();
  const from = Math.max(0, offset);
  const to = from + Math.max(1, Math.min(limit, 48)) - 1;
  const text = q.q.trim() ? likePattern(q.q) : null;

  if (q.tab === "opportunities") {
    let query = db
      .from("public_opportunities")
      .select("*", { count: "exact" })
      .eq("status", "open");
    if (q.category !== "All") query = query.eq("category", q.category);
    if (q.loc === "remote") query = query.eq("location_type", "remote");
    if (q.loc === "in_person") query = query.eq("location_type", "in_person");
    if (text) query = query.ilike("search_text", text);
    const res = await query.order("first_published_at", { ascending: false }).range(from, to);
    const rows = check(res);
    return {
      items: rows.map((r) => ({
        kind: "opportunity",
        opportunity: opportunity(r),
        founderName: r.founder_name ?? "",
        founderTone: r.founder_avatar_tone ?? 0,
      })),
      total: res.count ?? rows.length,
      options: [],
    };
  }

  if (q.tab === "founders") {
    let query = db.from("public_founders").select("*", { count: "exact" });
    // Locations are free text: "Minnesota" and "minnesota" are the same choice.
    if (q.floc !== "any") query = query.ilike("location", exactPattern(q.floc));
    if (text) query = query.ilike("search_text", text);
    const res = await query.order("first_published_at", { ascending: false }).range(from, to);
    const rows = check(res);
    const ids = rows.map((r) => r.id!);
    const [projects, counts, locs] = await Promise.all([
      ids.length
        ? db.from("public_projects").select("founder_id, name").in("founder_id", ids)
        : Promise.resolve({ data: [], error: null }),
      openCounts("founder_id", ids),
      db.from("public_founders").select("location").neq("location", ""),
    ]);
    const byFounder = new Map<string, string[]>();
    for (const p of check(projects) as { founder_id: string; name: string }[]) {
      byFounder.set(p.founder_id, [...(byFounder.get(p.founder_id) ?? []), p.name]);
    }
    return {
      items: rows.map((r) => ({
        kind: "founder",
        founder: founder(r),
        projects: byFounder.get(r.id!) ?? [],
        openCount: counts.get(r.id!) ?? 0,
      })),
      total: res.count ?? rows.length,
      options: distinctText(check(locs).map((l) => l.location!)),
    };
  }

  let query = db.from("public_projects").select("*", { count: "exact" });
  if (q.stage !== "All") query = query.eq("stage", q.stage);
  if (q.pcat !== "any") query = query.eq("category", q.pcat);
  if (text) query = query.ilike("search_text", text);
  const res = await query.order("first_published_at", { ascending: false }).range(from, to);
  const rows = check(res);
  const [counts, cats] = await Promise.all([
    openCounts(
      "project_id",
      rows.map((r) => r.id!),
    ),
    db.from("public_projects").select("category").neq("category", ""),
  ]);
  return {
    items: rows.map((r) => ({
      kind: "project",
      project: project(r),
      founderName: r.founder_name ?? "",
      founderTone: r.founder_avatar_tone ?? 0,
      openCount: counts.get(r.id!) ?? 0,
    })),
    total: res.count ?? rows.length,
    options: [...new Set(check(cats).map((c) => c.category!))].sort(),
  };
}
