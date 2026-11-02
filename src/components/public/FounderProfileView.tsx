import { VERIFIED_NOTE, displayUrl, firstName, plural } from "@/lib/content";
import type { PublicFounder, PublicOpportunity, PublicProject } from "@/lib/data/public";
import { Avatar, Eyebrow, MetaIcon } from "./Bits";
import { OpportunityCard, ProjectCard } from "./Cards";
import { Breadcrumbs, KeepExploring } from "./Common";
import { ReportLink } from "./ReportLink";
import { CopyLink } from "./CopyLink";
import styles from "./Detail.module.css";

export function founderLinks(f: Pick<PublicFounder, "websiteUrl" | "socialUrl">) {
  return [
    f.websiteUrl ? { label: "Website", url: f.websiteUrl } : null,
    f.socialUrl ? { label: "Link", url: f.socialUrl } : null,
  ].filter((x): x is { label: string; url: string } => !!x);
}

/** Founder profile: sticky founder panel, then open opportunities first, then projects. */
export function FounderProfileView({
  founder: f,
  opportunities,
  projects,
  openCounts,
  siteUrl,
  preview,
}: {
  founder: PublicFounder;
  opportunities: PublicOpportunity[];
  projects: PublicProject[];
  openCounts: Map<string, number>;
  siteUrl: string;
  preview?: boolean;
}) {
  const links = founderLinks(f);
  return (
    <div className={styles.page}>
      <Breadcrumbs
        back={{ label: "Explore founders", href: "/?tab=founders#explore" }}
        items={[{ label: f.name, color: "var(--yellow)" }]}
        preview={preview}
      />
      <div className={styles.profileGrid}>
        <aside className={styles.founderPanel} aria-label="About this founder">
          <Avatar name={f.name} tone={f.avatarTone} imageUrl={f.photoUrl} size={92} />
          <div>
            <Eyebrow>Founder</Eyebrow>
            <h1 className={styles.h1Profile}>{f.name}</h1>
            {f.location && (
              <p className={styles.metaItem}>
                <MetaIcon kind="pin" />
                {f.location}
              </p>
            )}
          </div>
          <p className={styles.bio}>{f.bio}</p>
          {links.length > 0 && (
            <ul className={styles.linkList}>
              {links.map((l) => (
                <li key={l.label}>
                  {preview ? (
                    <span className={styles.linkButton}>
                      <strong>{l.label}</strong> {displayUrl(l.url)}
                    </span>
                  ) : (
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.linkButton}
                    >
                      <strong>{l.label}</strong> {displayUrl(l.url)}{" "}
                      <span aria-hidden="true">↗</span>
                      <span className="visually-hidden"> (opens in a new tab)</span>
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className={styles.panelShare}>
            <CopyLink
              url={`${siteUrl}/founders/${f.slug}`}
              label="Share this profile"
              disabled={preview}
            />
          </div>
          <p className={styles.small}>{VERIFIED_NOTE}</p>
        </aside>

        <div className={styles.listings}>
          {opportunities.length > 0 && (
            <section aria-labelledby="open-opps">
              <div className={styles.sectionHead}>
                <h2 id="open-opps" className={styles.h2}>
                  Open <span className={styles.highlight}>opportunities</span>
                </h2>
                <p className={styles.count}>{opportunities.length} open</p>
              </div>
              <div className={styles.cardGrid}>
                {opportunities.map((o) => (
                  <OpportunityCard key={o.id} opportunity={o} preview={preview} />
                ))}
              </div>
            </section>
          )}
          {projects.length > 0 && (
            <section aria-labelledby="building">
              <div className={styles.sectionHead}>
                <h2 id="building" className={styles.h2}>
                  What {firstName(f.name)} is building
                </h2>
                <p className={styles.count}>{plural(projects.length, "project", "projects")}</p>
              </div>
              <div className={styles.rowList}>
                {projects.map((p) => (
                  <ProjectCard
                    key={p.id}
                    project={p}
                    openCount={openCounts.get(p.id) ?? 0}
                    preview={preview}
                  />
                ))}
              </div>
            </section>
          )}
          {opportunities.length === 0 && projects.length === 0 && (
            <p className={styles.emptyNote}>
              {firstName(f.name)} has no open opportunities right now.
            </p>
          )}
          {!preview && <KeepExploring />}
          {!preview && <ReportLink kind="founder" id={f.id} />}
        </div>
      </div>
    </div>
  );
}
