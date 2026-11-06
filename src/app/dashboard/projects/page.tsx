import Link from "next/link";
import { Badge } from "@/components/dashboard/Badge";
import {
  CopyLinkButton,
  NewOpportunityButton,
  NewProjectButton,
} from "@/components/dashboard/Controls";
import styles from "@/components/dashboard/Dashboard.module.css";
import { Monogram, StagePill } from "@/components/public/Bits";
import { plural, toneFor, type Stage } from "@/lib/content";
import { getDashboardAfterSetup } from "@/lib/data/dashboard";
import { projectTitle } from "@/lib/dashboardItems";
import { publicEnv } from "@/lib/env";

export const metadata = { title: "My Businesses & Projects" };

export default async function ProjectsPage() {
  const d = await getDashboardAfterSetup();
  const site = publicEnv().siteUrl;
  return (
    <div className={styles.page}>
      <div className={styles.listHead}>
        <div>
          <h1 className={styles.h1}>My Businesses &amp; Projects</h1>
          <p className={styles.lead}>
            Each published business or project has its own page and appears in Explore.
          </p>
        </div>
        <NewProjectButton />
      </div>
      {d.projects.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>No businesses or projects yet</p>
          <p className={styles.muted}>
            Add anything you&rsquo;re building or offering: a business, brand, studio, product,
            service or community effort. Ideas are welcome. You don&rsquo;t need one to post an
            opportunity.
          </p>
          <NewProjectButton />
        </div>
      ) : (
        <ul className={styles.rows}>
          {d.projects.map((p) => {
            const open = d.opportunities.filter(
              (o) =>
                o.published?.projectId === p.id &&
                o.publication === "published" &&
                o.status === "open",
            ).length;
            const live = p.publication === "published";
            const title = projectTitle(p);
            return (
              <li key={p.id} className={styles.row}>
                <Monogram name={title} tone={toneFor(p.id)} imageUrl={p.logoUrl} size={52} />
                <div className={styles.rowMain}>
                  <div className={styles.rowTags}>
                    <Badge
                      kind={
                        p.publication === "never" ? "draft" : live ? "published" : "unpublished"
                      }
                    />
                    {p.held && <Badge kind="review" />}
                    {p.removed && <Badge kind="removed" />}
                    {p.changed && live && <Badge kind="changes" />}
                    {p.draft.fields.stage && <StagePill stage={p.draft.fields.stage as Stage} />}
                  </div>
                  <h2 className={styles.rowTitle}>{title}</h2>
                  <p className={styles.rowSub}>
                    {p.draft.fields.shortDescription || "No description yet"} ·{" "}
                    {open
                      ? plural(open, "open opportunity", "open opportunities")
                      : "No open opportunities"}
                  </p>
                </div>
                <div className={styles.rowActions}>
                  <Link href={`/dashboard/projects/${p.id}`} className={styles.editBtn}>
                    {p.publication === "never" ? "Finish draft" : "Edit"}
                    <span className="visually-hidden"> {title}</span>
                  </Link>
                  {live && (
                    <>
                      <a
                        href={`${site}/projects/${p.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.rowBtn}
                      >
                        View<span className="visually-hidden"> {title} (opens in a new tab)</span>{" "}
                        <span aria-hidden="true">↗</span>
                      </a>
                      <CopyLinkButton url={`${site}/projects/${p.slug}`} />
                      <NewOpportunityButton
                        projectId={p.id}
                        className={styles.rowBtn}
                        label="+ Opportunity"
                      />
                    </>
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
