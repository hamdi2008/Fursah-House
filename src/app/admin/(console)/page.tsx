import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/admin/Admin.module.css";
import {
  Badge,
  formatWhen,
  PageHead,
  Panel,
  ReportStatusBadge,
  SourceBadge,
} from "@/components/admin/Bits";
import { getActivity, getAdminData, getMetrics } from "@/lib/admin/data";
import { attentionItems } from "./attention";

export const metadata: Metadata = { title: "Overview" };

const TILES = [
  { key: "founder_accounts", label: "Founder accounts", dot: "var(--yellow)" },
  { key: "published_profiles", label: "Published profiles", dot: "var(--yellow)" },
  { key: "published_projects", label: "Published projects", dot: "var(--cobalt)" },
  { key: "open_opportunities", label: "Open opportunities", dot: "var(--coral)" },
  { key: "new_reports", label: "New reports", dot: "var(--mint)" },
  { key: "items_needing_review", label: "Items needing review", dot: "var(--mint)" },
  { key: "restricted_accounts", label: "Restricted accounts", dot: "var(--pink)" },
];

const MEASURES = [
  { key: "views_30d", label: "Opportunity views" },
  { key: "respond_clicks_30d", label: "Respond clicks" },
  { key: "report_submissions_30d", label: "Reports submitted" },
  { key: "reported_listings_30d", label: "Listings reported" },
];

export default async function AdminOverview() {
  const [data, metrics, activity] = await Promise.all([
    getAdminData(),
    getMetrics(),
    getActivity(5),
  ]);
  const attention = attentionItems(data);
  const recent = [...data.projects, ...data.opportunities]
    .filter((i) => i.publication !== "never")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5);

  return (
    <>
      <PageHead title="Overview" lead="What’s happening, what needs you, and where to go next." />
      <ul className={styles.tiles} aria-label="Platform counts">
        {TILES.map((t) => (
          <li key={t.key} className={styles.tile}>
            <p className={styles.tileLabel}>
              <span className={styles.navDot} style={{ background: t.dot }} aria-hidden="true" />
              {t.label}
            </p>
            <p className={styles.tileValue}>{metrics[t.key] ?? 0}</p>
          </li>
        ))}
      </ul>

      <div className={styles.twoCol}>
        <div className={styles.stack}>
          <Panel
            title="Needs attention"
            strong
            aside={<span className={styles.small}>{attention.length} items</span>}
          >
            {attention.length === 0 ? (
              <p className={styles.muted}>Nothing needs you right now.</p>
            ) : (
              <ul className={styles.attention}>
                {attention.slice(0, 8).map((a) => (
                  <li key={a.key} className={styles.attentionItem}>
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
            {attention.length > 8 && (
              <p>
                <Link href="/admin/reports">See all {attention.length}</Link>
              </p>
            )}
          </Panel>
          <Panel title="Last 30 days">
            <ul className={styles.tiles} style={{ marginBottom: 0 }}>
              {MEASURES.map((m) => (
                <li key={m.key} className={styles.tile} style={{ background: "var(--cream)" }}>
                  <p className={styles.tileLabel}>{m.label}</p>
                  <p className={styles.tileValue}>{metrics[m.key] ?? 0}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className={styles.stack}>
          <Panel title="Recent admin activity">
            {activity.length === 0 ? (
              <p className={styles.muted}>No admin activity yet.</p>
            ) : (
              <ul className={styles.feed}>
                {activity.map((a) => (
                  <li key={a.id}>
                    <p className={styles.feedTitle}>{a.action}</p>
                    <p className={styles.feedMeta}>
                      {a.target_label ? `${a.target_label} · ` : ""}
                      {formatWhen(a.at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="New founders">
            <ul className={styles.feed}>
              {data.founders.slice(0, 5).map((f) => (
                <li key={f.id}>
                  <p className={styles.feedTitle}>
                    <Link href={`/admin/founders/${f.id}`}>{f.name}</Link>
                  </p>
                  <p className={styles.feedMeta}>
                    Signed up {formatWhen(f.createdAt)}
                    {!f.verified && " · email not verified"}
                  </p>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Recently updated content">
            {recent.length === 0 ? (
              <p className={styles.muted}>Nothing published yet.</p>
            ) : (
              <ul className={styles.feed}>
                {recent.map((i) => (
                  <li key={i.id}>
                    <p className={styles.feedTitle}>
                      <Link
                        href={`/admin/${i.kind === "project" ? "projects" : "opportunities"}/${i.id}`}
                      >
                        {i.name}
                      </Link>
                    </p>
                    <p className={styles.feedMeta}>
                      {i.kind === "project" ? "Project" : "Opportunity"} · {formatWhen(i.updatedAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
