import Link from "next/link";
import {
  founderNames,
  listFounders,
  listOpenOpportunities,
  listProjects,
  openCountsByProject,
} from "@/lib/data/public";
import { FounderCard, OpportunityCard, ProjectCard } from "./Cards";
import styles from "./Explore.module.css";

const TABS = [
  {
    id: "opportunities",
    label: "Opportunities",
    empty: "open opportunities",
    one: "open opportunity",
    color: "var(--coral)",
  },
  { id: "founders", label: "Founders", empty: "founders", one: "founder", color: "var(--yellow)" },
  { id: "projects", label: "Projects", empty: "projects", one: "project", color: "var(--cobalt)" },
] as const;
export type ExploreTab = (typeof TABS)[number]["id"];

export function parseTab(v: unknown): ExploreTab {
  return TABS.some((t) => t.id === v) ? (v as ExploreTab) : "opportunities";
}

// M1: real published listings with tab state in the URL. Search, filters, Load More and
// pushState/popstate behaviour arrive in M2.
export async function Explore({ tab }: { tab: ExploreTab }) {
  const current = TABS.find((t) => t.id === tab)!;
  return (
    <section id="explore" className={styles.explore} aria-labelledby="explore-title">
      <h2 id="explore-title" className={styles.title}>
        Explore Fursah House
      </h2>
      <nav aria-label="Explore listings" className={styles.tabs}>
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/?tab=${t.id}#explore`}
            scroll={false}
            className={`${styles.tab} ${t.id === tab ? styles.active : ""}`}
            aria-current={t.id === tab ? "page" : undefined}
          >
            <span aria-hidden="true" className={styles.key} style={{ background: t.color }} />
            {t.label}
          </Link>
        ))}
      </nav>
      <Listings tab={tab} emptyLabel={current.empty} oneLabel={current.one} />
    </section>
  );
}

async function Listings({
  tab,
  emptyLabel,
  oneLabel,
}: {
  tab: ExploreTab;
  emptyLabel: string;
  oneLabel: string;
}) {
  let content: React.ReactNode[] = [];
  if (tab === "opportunities") {
    const opps = await listOpenOpportunities();
    const names = await founderNames(opps.map((o) => o.founderId));
    content = opps.map((o) => (
      <li key={o.id}>
        <OpportunityCard opportunity={o} founderName={names.get(o.founderId)?.name} />
      </li>
    ));
  } else if (tab === "founders") {
    const founders = await listFounders();
    content = founders.map((f) => (
      <li key={f.id}>
        <FounderCard founder={f} />
      </li>
    ));
  } else {
    const projects = await listProjects();
    const [names, counts] = await Promise.all([
      founderNames(projects.map((p) => p.founderId)),
      openCountsByProject(projects.map((p) => p.id)),
    ]);
    content = projects.map((p) => (
      <li key={p.id}>
        <ProjectCard
          project={p}
          layout="card"
          founderName={names.get(p.founderId)?.name}
          openCount={counts.get(p.id) ?? 0}
        />
      </li>
    ));
  }

  if (content.length === 0) {
    return (
      <div className={styles.empty}>
        <p className={styles.emptyTitle}>No {emptyLabel} published yet.</p>
        <p className={styles.emptyBody}>
          New listings appear here as soon as founders publish them.
        </p>
      </div>
    );
  }
  return (
    <>
      <p className={styles.count} aria-live="polite">
        Showing {content.length} {content.length === 1 ? oneLabel : emptyLabel}
      </p>
      <ul className={styles.grid}>{content}</ul>
    </>
  );
}
