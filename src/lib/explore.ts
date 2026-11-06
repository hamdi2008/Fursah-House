// Explore state shared by the server (first render) and the browser (URL state, fetches).
// Approved URL params: ?tab=&q=&category=&stage= . The location/category selects stay in page state.

import { CATEGORIES, STAGES } from "@/lib/content";

export const EXPLORE_TABS = [
  {
    id: "opportunities",
    label: "Opportunities",
    short: "Opportunities",
    noun: "opportunities",
    label2: "open opportunities",
    none: "No open opportunities",
    one: "open opportunity",
    color: "var(--coral)",
  },
  {
    id: "founders",
    label: "Founders",
    short: "Founders",
    noun: "founders",
    label2: "founders",
    none: "No founders",
    one: "founder",
    color: "var(--yellow)",
  },
  {
    id: "projects",
    label: "Businesses & Projects",
    short: "Businesses",
    noun: "businesses and projects",
    label2: "businesses and projects",
    none: "No businesses or projects",
    one: "business or project",
    color: "var(--cobalt)",
  },
] as const;

export type ExploreTab = (typeof EXPLORE_TABS)[number]["id"];

export const PAGE_SIZE = 6;

export type ExploreQuery = {
  tab: ExploreTab;
  q: string;
  /** Opportunity category, or "All". */
  category: string;
  /** Opportunities: any | remote | in_person. */
  loc: string;
  /** Project stage, or "All". */
  stage: string;
  /** Founders: location or "any". */
  floc: string;
  /** Projects: category or "any". */
  pcat: string;
};

export const DEFAULT_QUERY: ExploreQuery = {
  tab: "opportunities",
  q: "",
  category: "All",
  loc: "any",
  stage: "All",
  floc: "any",
  pcat: "any",
};

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

function get(p: Params, k: string): string {
  const v = p instanceof URLSearchParams ? p.get(k) : p[k];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export function parseExploreQuery(p: Params): ExploreQuery {
  const tab = get(p, "tab");
  const category = get(p, "category");
  const stage = get(p, "stage");
  const loc = get(p, "loc");
  return {
    ...DEFAULT_QUERY,
    tab: EXPLORE_TABS.some((t) => t.id === tab) ? (tab as ExploreTab) : "opportunities",
    q: get(p, "q").slice(0, 100),
    category: (CATEGORIES as readonly string[]).includes(category) ? category : "All",
    stage: (STAGES as readonly string[]).includes(stage) ? stage : "All",
    loc: loc === "remote" || loc === "in_person" ? loc : "any",
    floc: get(p, "floc") || "any",
    pcat: get(p, "pcat") || "any",
  };
}

/** The URL that represents this state (only the approved params, defaults omitted). */
export function exploreUrl(q: ExploreQuery): string {
  const sp = new URLSearchParams({ tab: q.tab });
  if (q.q.trim()) sp.set("q", q.q.trim());
  if (q.tab === "opportunities" && q.category !== "All") sp.set("category", q.category);
  if (q.tab === "projects" && q.stage !== "All") sp.set("stage", q.stage);
  return `/?${sp.toString()}`;
}

/** Query string for the /api/explore endpoint (includes the select filters). */
export function exploreApiParams(q: ExploreQuery, offset: number): string {
  const sp = new URLSearchParams({ tab: q.tab, offset: String(offset) });
  for (const k of ["q", "category", "loc", "stage", "floc", "pcat"] as const) sp.set(k, q[k]);
  return sp.toString();
}

export function filtersActive(q: ExploreQuery): boolean {
  if (q.q.trim()) return true;
  if (q.tab === "opportunities") return q.category !== "All" || q.loc !== "any";
  if (q.tab === "founders") return q.floc !== "any";
  return q.stage !== "All" || q.pcat !== "any";
}
