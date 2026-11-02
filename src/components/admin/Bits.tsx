import Link from "next/link";
import type { ReactNode } from "react";
import type { Visibility } from "@/lib/admin/visibility";
import styles from "./Admin.module.css";

export const REASON_LABEL: Record<string, string> = {
  spam_misleading: "Spam or misleading information",
  suspicious_fraud: "Suspicious or fraudulent activity",
  inappropriate: "Inappropriate content",
  other: "Other",
};

export const HOLD_LABEL: Record<string, string> = {
  suspicious_link: "Suspicious link",
  duplicate_content: "Copies content already published",
};

export const REPORT_STATUS: Record<string, string> = {
  new: "New",
  in_review: "In review",
  resolved: "Resolved",
  dismissed: "Dismissed",
  received: "Received",
  under_review: "Under review",
  upheld: "Upheld",
  reversed: "Reversed",
};

/** Times are shown in UTC so every record lines up with the activity export. */
export function formatWhen(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

export function VisBadge({ v }: { v: Visibility }) {
  return <span className={`${styles.badge} ${styles[`badge_${v.tone}`]}`}>{v.label}</span>;
}

export function Badge({
  tone,
  children,
}: {
  tone: "public" | "hidden" | "review" | "muted" | "new" | "source";
  children: ReactNode;
}) {
  return <span className={`${styles.badge} ${styles[`badge_${tone}`]}`}>{children}</span>;
}

export function ReportStatusBadge({ status }: { status: string }) {
  const tone =
    status === "new" || status === "received"
      ? "new"
      : status === "in_review" || status === "under_review"
        ? "review"
        : status === "reversed"
          ? "public"
          : "muted";
  return <Badge tone={tone}>{REPORT_STATUS[status] ?? status}</Badge>;
}

const SOURCE = {
  visitor: ["▲", "Visitor report"],
  auto: ["⚙", "Automated flag"],
  reconsideration: ["↺", "Reconsideration"],
} as const;

export function SourceBadge({ source }: { source: keyof typeof SOURCE }) {
  return (
    <Badge tone="source">
      <span aria-hidden="true">{SOURCE[source][0]}</span>
      {SOURCE[source][1]}
    </Badge>
  );
}

export function PageHead({
  title,
  lead,
  eyebrow,
  back,
  badges,
}: {
  title: string;
  lead?: ReactNode;
  eyebrow?: ReactNode;
  back?: { href: string; label: string };
  badges?: ReactNode;
}) {
  return (
    <div className={styles.head}>
      {back && (
        <Link href={back.href} className={styles.back}>
          <span aria-hidden="true">←</span> {back.label}
        </Link>
      )}
      {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
      <h1 className={styles.title}>{title}</h1>
      {lead && <p className={styles.lead}>{lead}</p>}
      {badges && <div className={styles.badges}>{badges}</div>}
    </div>
  );
}

export function Panel({
  title,
  aside,
  strong,
  children,
  id,
}: {
  title: string;
  aside?: ReactNode;
  strong?: boolean;
  children: ReactNode;
  id?: string;
}) {
  const hid = id ?? `p-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <section
      className={`${styles.panel} ${strong ? styles.panelStrong : ""}`}
      aria-labelledby={hid}
    >
      <div className={styles.panelHead}>
        <h2 id={hid} className={styles.panelTitle}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Search box and filter chips for a list page. Plain GET links and forms: no client code. */
export function ListToolbar({
  path,
  q,
  filter,
  chips,
  searchLabel,
}: {
  path: string;
  q: string;
  filter: string;
  chips: { key: string; label: string; count: number }[];
  searchLabel: string;
}) {
  const href = (key: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (key !== "all") p.set("filter", key);
    const s = p.toString();
    return s ? `${path}?${s}` : path;
  };
  return (
    <div className={styles.toolbar}>
      <form method="get" action={path} className={styles.search} role="search">
        <label htmlFor="admin-search" className="visually-hidden">
          {searchLabel}
        </label>
        <input
          id="admin-search"
          type="search"
          name="q"
          defaultValue={q}
          className={styles.searchInput}
          placeholder={searchLabel}
        />
        {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
        <button type="submit" className="btn btn-dark">
          Search
        </button>
      </form>
      <ul className={styles.chips} aria-label="Filter">
        {chips.map((c) => (
          <li key={c.key}>
            <Link
              href={href(c.key)}
              className={styles.chip}
              aria-current={filter === c.key ? "page" : undefined}
            >
              {c.label} <span className={styles.chipCount}>{c.count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function param(v: string | string[] | undefined) {
  return typeof v === "string" ? v : "";
}
