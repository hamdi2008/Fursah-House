import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/admin/Admin.module.css";
import {
  Badge,
  formatWhen,
  PageHead,
  param,
  ReportStatusBadge,
  SourceBadge,
} from "@/components/admin/Bits";
import { getAdminData } from "@/lib/admin/data";
import { appealItem, attentionItems, reportItem, type AttentionItem } from "../attention";

export const metadata: Metadata = { title: "Reports & Moderation" };

const TABS = [
  { key: "needs", label: "Needs action" },
  { key: "new", label: "New" },
  { key: "in_review", label: "In review" },
  { key: "resolved", label: "Resolved" },
  { key: "dismissed", label: "Dismissed" },
  { key: "reconsideration", label: "Reconsideration" },
];
const SOURCES = [
  { key: "all", label: "All sources" },
  { key: "visitor", label: "Visitor reports" },
  { key: "auto", label: "Automated flags" },
  { key: "reconsideration", label: "Reconsideration" },
];

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === param(sp.tab)) ? param(sp.tab) : "needs";
  const source = param(sp.source) || "all";
  const data = await getAdminData();

  const byTab = (key: string): AttentionItem[] =>
    key === "needs"
      ? attentionItems(data)
      : key === "reconsideration"
        ? data.appeals.map((a) => appealItem(data, a))
        : data.reports.filter((r) => r.status === key).map((r) => reportItem(data, r));
  const rows = byTab(tab).filter((i) => source === "all" || i.source === source);
  const href = (t: string, s: string) => {
    const p = new URLSearchParams();
    if (t !== "needs") p.set("tab", t);
    if (s !== "all") p.set("source", s);
    const q = p.toString();
    return q ? `/admin/reports?${q}` : "/admin/reports";
  };

  return (
    <>
      <PageHead
        title="Reports & Moderation"
        lead="Visitor reports, automated flags and reconsideration requests. Report status and content decisions are separate."
      />
      <div className={styles.toolbar}>
        <ul className={styles.chips} aria-label="Report status">
          {TABS.map((t) => (
            <li key={t.key}>
              <Link
                href={href(t.key, source)}
                className={styles.chip}
                aria-current={tab === t.key ? "page" : undefined}
              >
                {t.label} <span className={styles.chipCount}>{byTab(t.key).length}</span>
              </Link>
            </li>
          ))}
        </ul>
        <ul className={styles.chips} aria-label="Source">
          {SOURCES.map((s) => (
            <li key={s.key}>
              <Link
                href={href(tab, s.key)}
                className={styles.chip}
                aria-current={source === s.key ? "page" : undefined}
              >
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {rows.length === 0 ? (
        <p className={styles.empty}>Nothing here.</p>
      ) : (
        <ul className={styles.attention}>
          {rows.map((a) => (
            <li key={a.key} className={styles.attentionItem} style={{ background: "var(--white)" }}>
              <div>
                <div className={styles.badges} style={{ marginTop: 0 }}>
                  <SourceBadge source={a.source} />
                  <ReportStatusBadge status={a.status} />
                  {a.important && <Badge tone="hidden">Important</Badge>}
                </div>
                <h3>{a.title}</h3>
                <p>
                  {a.meta} · {formatWhen(a.at)}
                </p>
              </div>
              <Link href={a.href} className="btn btn-dark">
                {a.cta} <span aria-hidden="true">→</span>
                <span className="visually-hidden">: {a.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
