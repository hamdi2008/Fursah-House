import type { AdminData, ReportRow } from "@/lib/admin/data";
import { targetHref, targetLabel } from "@/lib/admin/data";
import { HOLD_LABEL, REASON_LABEL } from "@/components/admin/Bits";

export type AttentionItem = {
  key: string;
  source: "visitor" | "auto";
  status: string;
  title: string;
  meta: string;
  at: string;
  href: string;
  cta: string;
  important: boolean;
};

const KIND_LABEL: Record<string, string> = {
  founder: "Profile",
  founder_profile: "Profile",
  project: "Project",
  opportunity: "Opportunity",
};

export function reportItem(data: AdminData, r: ReportRow): AttentionItem {
  return {
    key: r.id,
    source: r.source as "visitor" | "auto",
    status: r.status,
    title: `R-${r.number} · ${REASON_LABEL[r.reason] ?? r.reason}`,
    meta: `${KIND_LABEL[r.target_type]}: ${targetLabel(data, r.target_type, r.target_id)}${
      r.merged_count > 0 ? ` · ${r.merged_count + 1} reports` : ""
    }`,
    at: r.last_reported_at,
    href: `/admin/reports/${r.id}`,
    cta: r.status === "in_review" ? "Continue" : r.status === "new" ? "Review" : "Open",
    important: r.important,
  };
}

/** Open reports and held publications, important first, then newest. */
export function attentionItems(data: AdminData): AttentionItem[] {
  const reports = data.reports
    .filter((r) => r.status === "new" || r.status === "in_review")
    .map((r) => reportItem(data, r));
  const holds = data.holds.map((h) => {
    const type = h.target_type === "founder_profile" ? "founder" : h.target_type;
    return {
      key: h.id,
      source: "auto" as const,
      status: "new",
      title: `Publishing held: ${HOLD_LABEL[h.reason_code] ?? h.reason_code}`,
      meta: `${KIND_LABEL[h.target_type]}: ${targetLabel(data, type, h.target_id)}`,
      at: h.created_at,
      href: targetHref(type, h.target_id),
      cta: "Decide",
      important: false,
    };
  });
  return [...reports, ...holds].sort(
    (a, b) => Number(b.important) - Number(a.important) || b.at.localeCompare(a.at),
  );
}
