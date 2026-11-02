import Link from "next/link";
import styles from "@/components/dashboard/Dashboard.module.css";
import { activityWindowStart, getDashboard, getStats } from "@/lib/data/dashboard";
import { opportunityTitle } from "@/lib/dashboardItems";

export const metadata = { title: "Activity" };

/** Basic founder Activity: page views and Respond clicks per opportunity. */
export default async function ActivityPage() {
  const [d, stats] = await Promise.all([getDashboard(), getStats()]);
  const since = activityWindowStart();
  const rows = d.opportunities
    .filter((o) => o.publication !== "never")
    .map((o) => {
      const mine = stats.filter((s) => s.opportunityId === o.id);
      const sum = (list: typeof mine, k: "views" | "respondClicks") =>
        list.reduce((n, s) => n + s[k], 0);
      const recent = mine.filter((s) => s.day >= since);
      return {
        id: o.id,
        title: opportunityTitle(o),
        views30: sum(recent, "views"),
        clicks30: sum(recent, "respondClicks"),
        views: sum(mine, "views"),
        clicks: sum(mine, "respondClicks"),
      };
    });

  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1 className={styles.h1}>Activity</h1>
        <p className={styles.lead}>How often people open your opportunities and click Respond.</p>
      </div>
      <p className={styles.notice}>
        A Respond click means someone opened your email app link or your response link. It
        doesn&rsquo;t tell us whether they sent anything, so it isn&rsquo;t a confirmed contact.
        Your own visits aren&rsquo;t counted.
      </p>
      {rows.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>No activity yet</p>
          <p className={styles.muted}>
            When you publish an opportunity, its views and Respond clicks show up here.
          </p>
          <Link href="/dashboard/opportunities" className="btn btn-dark">
            Go to My Opportunities
          </Link>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className="visually-hidden">Views and Respond clicks per opportunity</caption>
            <thead>
              <tr>
                <th scope="col">Opportunity</th>
                <th scope="col">Views · 30 days</th>
                <th scope="col">Respond clicks · 30 days</th>
                <th scope="col">Views · all time</th>
                <th scope="col">Respond clicks · all time</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <th scope="row">
                    <Link href={`/dashboard/opportunities/${r.id}`}>{r.title}</Link>
                  </th>
                  <td>{r.views30}</td>
                  <td>{r.clicks30}</td>
                  <td>{r.views}</td>
                  <td>{r.clicks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
