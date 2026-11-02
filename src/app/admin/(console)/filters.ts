import type { Visibility } from "@/lib/admin/visibility";

type Filterable = {
  visibility: Visibility;
  removed?: boolean;
  held?: unknown;
  openReports: number;
};

export const CONTENT_FILTERS = [
  { key: "all", label: "All" },
  { key: "public", label: "Public" },
  { key: "review", label: "In review" },
  { key: "removed", label: "Removed" },
  { key: "hidden", label: "Not public" },
  { key: "reported", label: "Reported" },
] as const;

export function matchesContent(item: Filterable, filter: string) {
  switch (filter) {
    case "public":
      return item.visibility.tone === "public";
    case "review":
      return !!item.held;
    case "removed":
      return !!item.removed;
    case "hidden":
      return item.visibility.tone !== "public";
    case "reported":
      return item.openReports > 0;
    default:
      return true;
  }
}

export function chipsFor<T>(
  items: T[],
  filters: readonly { key: string; label: string }[],
  match: (item: T, key: string) => boolean,
) {
  return filters.map((f) => ({ ...f, count: items.filter((i) => match(i, f.key)).length }));
}

export function searchMatch(q: string, ...fields: (string | null | undefined)[]) {
  if (!q) return true;
  const needle = q.toLowerCase();
  return fields.some((f) => f?.toLowerCase().includes(needle));
}
