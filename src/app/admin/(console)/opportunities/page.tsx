import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/admin/Admin.module.css";
import { formatWhen, ListToolbar, PageHead, param, VisBadge } from "@/components/admin/Bits";
import { getAdminData } from "@/lib/admin/data";
import { chipsFor, CONTENT_FILTERS, matchesContent, searchMatch } from "../filters";

export const metadata: Metadata = { title: "Opportunities" };

export default async function OpportunitiesPage({
  searchParams,
}: PageProps<"/admin/opportunities">) {
  const sp = await searchParams;
  const q = param(sp.q);
  const filter = param(sp.filter) || "all";
  const data = await getAdminData();
  const searched = data.opportunities.filter((p) =>
    searchMatch(q, p.name, p.founderName, p.projectName),
  );
  const rows = searched.filter((p) => matchesContent(p, filter));
  return (
    <>
      <PageHead
        title="Opportunities"
        lead="Drafts show their name only. Their content stays private."
      />
      <ListToolbar
        path="/admin/opportunities"
        q={q}
        filter={filter}
        chips={chipsFor(searched, CONTENT_FILTERS, matchesContent)}
        searchLabel="Search by title, founder or project"
      />
      {rows.length === 0 ? (
        <p className={styles.empty}>No opportunities match.</p>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Opportunity</th>
              <th scope="col">Founder</th>
              <th scope="col">Visibility</th>
              <th scope="col">Open reports</th>
              <th scope="col">Updated</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/admin/opportunities/${p.id}`} className={styles.rowLink}>
                    {p.name}
                  </Link>
                </td>
                <td data-label="Founder">
                  <Link href={`/admin/founders/${p.founderId}`}>{p.founderName}</Link>
                </td>
                <td data-label="Visibility">
                  <VisBadge v={p.visibility} />
                  {p.projectName && <div className={styles.small}>Project: {p.projectName}</div>}
                  {p.held === "changes" && <div className={styles.small}>Changes in review</div>}
                </td>
                <td data-label="Open reports">{p.openReports}</td>
                <td data-label="Updated">{formatWhen(p.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
