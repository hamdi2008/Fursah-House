import Link from "next/link";
import { Badge } from "@/components/dashboard/Badge";
import {
  CopyLinkButton,
  NewOpportunityButton,
  StatusActions,
} from "@/components/dashboard/Controls";
import styles from "@/components/dashboard/Dashboard.module.css";
import { CategoryTag, CompensationPill } from "@/components/public/Bits";
import { formatDate, type Category, type Compensation } from "@/lib/content";
import { getDashboardAfterSetup, type DashOpportunity } from "@/lib/data/dashboard";
import { opportunityTitle } from "@/lib/dashboardItems";
import { publicEnv } from "@/lib/env";

export const metadata = { title: "My Opportunities" };

const FILTERS = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "paused", label: "Paused" },
  { id: "closed", label: "Closed" },
  { id: "drafts", label: "Drafts" },
] as const;

function matches(o: DashOpportunity, f: string) {
  if (f === "drafts") return o.publication === "never";
  if (f === "all") return true;
  return o.publication !== "never" && o.status === f;
}

export default async function OpportunitiesPage({
  searchParams,
}: PageProps<"/dashboard/opportunities">) {
  const d = await getDashboardAfterSetup();
  const site = publicEnv().siteUrl;
  const { status } = await searchParams;
  const filter = FILTERS.some((f) => f.id === status) ? (status as string) : "all";
  const shown = d.opportunities.filter((o) => matches(o, filter));
  const projectName = new Map(
    d.projects.map((p) => [p.id, p.draft.fields.name.trim() || "Untitled business or project"]),
  );

  return (
    <div className={styles.page}>
      <div className={styles.listHead}>
        <div>
          <h1 className={styles.h1}>My Opportunities</h1>
          <p className={styles.lead}>
            Open opportunities appear in Explore. Paused and closed pages stay at their links.
          </p>
        </div>
        <NewOpportunityButton />
      </div>
      <nav aria-label="Filter by status" className={styles.chips}>
        {FILTERS.map((f) => {
          const n = d.opportunities.filter((o) => matches(o, f.id)).length;
          return (
            <Link
              key={f.id}
              href={
                f.id === "all"
                  ? "/dashboard/opportunities"
                  : `/dashboard/opportunities?status=${f.id}`
              }
              className={`${styles.chip} ${filter === f.id ? styles.chipOn : ""}`}
              aria-current={filter === f.id ? "page" : undefined}
            >
              {f.label} · {n}
            </Link>
          );
        })}
      </nav>
      {shown.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>
            {d.opportunities.length ? "Nothing here" : "No opportunities yet"}
          </p>
          <p className={styles.muted}>
            An opportunity is something you&rsquo;re looking for or offering: help, a collaborator,
            early users, customers or support. It can be linked to a business or project, or stand
            on its own.
          </p>
          {d.opportunities.length === 0 && <NewOpportunityButton />}
        </div>
      ) : (
        <ul className={styles.rows}>
          {shown.map((o) => {
            const f = o.draft.fields;
            const title = opportunityTitle(o);
            const live = o.publication === "published";
            const part = f.projectId
              ? `Part of ${projectName.get(f.projectId) ?? "a business or project"}`
              : "Founder opportunity";
            return (
              <li key={o.id} className={styles.row}>
                <div className={styles.rowMain}>
                  <div className={styles.rowTags}>
                    {o.publication === "never" ? (
                      <Badge kind="draft" />
                    ) : !live ? (
                      <Badge kind="unpublished" />
                    ) : (
                      <Badge kind={o.status} />
                    )}
                    {o.held && <Badge kind="review" />}
                    {o.removed && <Badge kind="removed" />}
                    {o.changed && live && <Badge kind="changes" />}
                    {f.category && <CategoryTag category={f.category as Category} />}
                    {f.compensation && (
                      <CompensationPill compensation={f.compensation as Compensation} />
                    )}
                  </div>
                  <h2 className={styles.rowTitle}>{title}</h2>
                  <p className={styles.rowSub}>
                    {part}
                    {f.deadline
                      ? ` · ${o.status === "closed" ? "Closed" : "Closes"} ${formatDate(f.deadline)}`
                      : ""}
                  </p>
                </div>
                <div className={styles.rowActions}>
                  <Link href={`/dashboard/opportunities/${o.id}`} className={styles.editBtn}>
                    {o.publication === "never" ? "Finish draft" : "Edit"}
                    <span className="visually-hidden"> {title}</span>
                  </Link>
                  {live && (
                    <>
                      <a
                        href={`${site}/opportunities/${o.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.rowBtn}
                      >
                        View<span className="visually-hidden"> {title} (opens in a new tab)</span>{" "}
                        <span aria-hidden="true">↗</span>
                      </a>
                      <CopyLinkButton url={`${site}/opportunities/${o.slug}`} />
                    </>
                  )}
                  {o.publication !== "never" && (
                    <StatusActions id={o.id} status={o.status} title={title} />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
