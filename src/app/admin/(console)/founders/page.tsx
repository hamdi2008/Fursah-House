import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/admin/Admin.module.css";
import { formatWhen, ListToolbar, PageHead, param, VisBadge } from "@/components/admin/Bits";
import { getAdminData, type AdminFounder } from "@/lib/admin/data";
import { chipsFor, searchMatch } from "../filters";

export const metadata: Metadata = { title: "Founders" };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "public", label: "Public" },
  { key: "hidden", label: "Not public" },
  { key: "restricted", label: "Restricted" },
  { key: "reported", label: "Reported" },
];

function match(f: AdminFounder, key: string) {
  if (key === "public") return f.visibility.tone === "public";
  if (key === "hidden") return f.visibility.tone !== "public" && !f.restricted;
  if (key === "restricted") return f.restricted;
  if (key === "reported") return f.openReports > 0;
  return true;
}

export default async function FoundersPage({ searchParams }: PageProps<"/admin/founders">) {
  const sp = await searchParams;
  const q = param(sp.q);
  const filter = param(sp.filter) || "all";
  const data = await getAdminData();
  const searched = data.founders.filter((f) => searchMatch(q, f.name, f.email));
  const rows = searched.filter((f) => match(f, filter));
  return (
    <>
      <PageHead title="Founders" lead="Every founder account, public or not." />
      <ListToolbar
        path="/admin/founders"
        q={q}
        filter={filter}
        chips={chipsFor(searched, FILTERS, match)}
        searchLabel="Search by name or email"
      />
      {rows.length === 0 ? (
        <p className={styles.empty}>No founders match.</p>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Founder</th>
              <th scope="col">Visibility</th>
              <th scope="col">Public items</th>
              <th scope="col">Open reports</th>
              <th scope="col">Signed up</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => (
              <tr key={f.id}>
                <td>
                  <Link href={`/admin/founders/${f.id}`} className={styles.rowLink}>
                    {f.name}
                  </Link>
                  <div className={styles.small}>
                    {f.email}
                    {!f.verified && " · not verified"}
                  </div>
                </td>
                <td data-label="Visibility">
                  <VisBadge v={f.visibility} />
                </td>
                <td data-label="Public items">
                  {f.publishedProjects} projects · {f.publishedOpportunities} opportunities
                </td>
                <td data-label="Open reports">{f.openReports}</td>
                <td data-label="Signed up">{formatWhen(f.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
