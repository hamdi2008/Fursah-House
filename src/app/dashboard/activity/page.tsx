import Link from "next/link";
import styles from "@/components/dashboard/Dashboard.module.css";
import {
  activityWindowStart,
  getDashboard,
  getStats,
  totals,
  type StatRow,
} from "@/lib/data/dashboard";
import { opportunityTitle, projectTitle } from "@/lib/dashboardItems";

export const metadata = { title: "Activity" };

/** Basic founder Activity: views, visitors and Respond clicks for each public page. */
export default async function ActivityPage() {
  const [d, stats] = await Promise.all([getDashboard(), getStats()]);
  const since = activityWindowStart();
  const row = (type: StatRow["type"], id: string, title: string, kind: string, href: string) => {
    const mine = stats.filter((s) => s.type === type && s.id === id);
    return {
      key: `${type}-${id}`,
      type,
      kind,
      title,
      href,
      recent: totals(mine.filter((s) => s.day >= since)),
      all: totals(mine),
    };
  };
  const rows = [
    ...(d.setupDone
      ? [
          row(
            "founder",
            d.user.id,
            d.profile.published?.name ?? "Your profile",
            "Founder Profile",
            "/dashboard/profile",
          ),
        ]
      : []),
    ...d.projects
      .filter((p) => p.publication !== "never")
      .map((p) =>
        row("project", p.id, projectTitle(p), "Business or project", `/dashboard/projects/${p.id}`),
      ),
    ...d.opportunities
      .filter((o) => o.publication !== "never")
      .map((o) =>
        row(
          "opportunity",
          o.id,
          opportunityTitle(o),
          "Opportunity",
          `/dashboard/opportunities/${o.id}`,
        ),
      ),
  ];

  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1 className={styles.h1}>Activity</h1>
        <p className={styles.lead}>How often people open your pages and click Respond.</p>
      </div>
      <div className={styles.notice}>
        <ul className={styles.definitions}>
          <li>
            <strong>Views</strong> count every time a page is opened.
          </li>
          <li>
            <strong>Visitors</strong> count each person once per page per day, so the same person
            visiting on three days counts three times. We don&rsquo;t store who they are.
          </li>
          <li>
            <strong>Respond clicks</strong> mean someone opened your email link or response link. It
            doesn&rsquo;t tell us whether they sent anything, so it isn&rsquo;t a confirmed contact.
          </li>
        </ul>
        <p>Your own visits while signed in aren&rsquo;t counted. Drafts are never counted.</p>
      </div>
      {rows.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>No activity yet</p>
          <p className={styles.muted}>
            When your pages are public, their views and Respond clicks show up here.
          </p>
          <Link href="/dashboard" className="btn btn-dark">
            Go to Overview
          </Link>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.stackOnPhone}`}>
            <caption className="visually-hidden">
              Views, visitors and Respond clicks for each of your pages
            </caption>
            <thead>
              <tr>
                <th scope="col">Page</th>
                <th scope="col">Views · 30 days</th>
                <th scope="col">Visitors · 30 days</th>
                <th scope="col">Respond clicks · 30 days</th>
                <th scope="col">Views · all time</th>
                <th scope="col">Respond clicks · all time</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <th scope="row">
                    <span className={styles.rowKind}>{r.kind}</span>
                    <Link href={r.href}>{r.title}</Link>
                  </th>
                  <td data-label="Views · 30 days">{r.recent.views}</td>
                  <td data-label="Visitors · 30 days">{r.recent.visitors}</td>
                  <td data-label="Respond clicks · 30 days">
                    {r.type === "opportunity" ? r.recent.respondClicks : "—"}
                  </td>
                  <td data-label="Views · all time">{r.all.views}</td>
                  <td data-label="Respond clicks · all time">
                    {r.type === "opportunity" ? r.all.respondClicks : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
