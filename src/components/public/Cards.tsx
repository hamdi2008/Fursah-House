import { firstSentence, formatDate, plural, toneFor } from "@/lib/content";
import type { PublicFounder, PublicOpportunity, PublicProject } from "@/lib/data/public";
import { Avatar, CategoryTag, MaybeLink, MetaIcon, Monogram, StagePill, StatusPill } from "./Bits";
import styles from "./Cards.module.css";
import { CATEGORY_STYLE } from "@/lib/content";

export function opportunityLocation(o: Pick<PublicOpportunity, "locationType" | "locationText">) {
  if (o.locationType === "remote") return "Remote";
  if (o.locationType === "in_person") return o.locationText || "In person";
  return "";
}

/** Opportunity card used in Explore, on founder and project pages, and in previews. */
export function OpportunityCard({
  opportunity: o,
  founderName,
  preview,
  showStatus,
}: {
  opportunity: PublicOpportunity;
  founderName?: string;
  preview?: boolean;
  showStatus?: boolean;
}) {
  const soft = CATEGORY_STYLE[o.category]?.soft ?? "#F4EDE0";
  const loc = opportunityLocation(o);
  return (
    <article className={styles.card}>
      <div className={styles.tags}>
        <CategoryTag category={o.category} />
        {showStatus && <StatusPill status={o.status} />}
      </div>
      <h3 className={styles.title}>
        <MaybeLink href={`/opportunities/${o.slug}`} preview={preview} className={styles.stretched}>
          {o.title || "Your opportunity title"}
        </MaybeLink>
      </h3>
      {founderName && <p className={styles.by}>By {founderName}</p>}
      <p className={styles.excerpt}>{firstSentence(o.what)}</p>
      <div className={styles.receive} style={{ background: soft }}>
        <p className={styles.receiveLabel}>
          You receive{o.compensation ? ` · ${o.compensation}` : ""}
        </p>
        <p className={styles.receiveText}>{firstSentence(o.gain)}</p>
      </div>
      {(loc || o.deadline) && (
        <p className={styles.meta}>
          {loc && (
            <span className={styles.metaItem}>
              <MetaIcon kind="pin" />
              {loc}
            </span>
          )}
          {o.deadline && (
            <span className={styles.metaItem}>
              <MetaIcon kind="clock" />
              {o.status === "closed" ? "Closed" : "Closes"} {formatDate(o.deadline)}
            </span>
          )}
        </p>
      )}
      {o.project && (
        <p className={styles.partOf}>
          <Monogram name={o.project.name} tone={toneFor(o.project.id)} size={32} />
          <span>
            <span className={styles.partOfLead}>Part of</span>
            <span className={styles.partOfName}>{o.project.name}</span>
          </span>
        </p>
      )}
    </article>
  );
}

/** Wide project row (founder profile) and compact card (Explore). */
export function ProjectCard({
  project: p,
  openCount,
  founderName,
  preview,
  layout = "row",
}: {
  project: PublicProject;
  openCount?: number;
  founderName?: string;
  preview?: boolean;
  layout?: "row" | "card";
}) {
  return (
    <article className={`${styles.card} ${layout === "row" ? styles.projectRow : ""}`}>
      <Monogram
        name={p.name}
        tone={toneFor(p.id)}
        imageUrl={p.logoUrl}
        size={layout === "row" ? 56 : 48}
      />
      <div className={styles.projectMain}>
        <h3 className={styles.title}>
          <MaybeLink href={`/projects/${p.slug}`} preview={preview} className={styles.stretched}>
            {p.name || "Your business or project name"}
          </MaybeLink>
        </h3>
        {founderName && <p className={styles.by}>By {founderName}</p>}
        <p className={styles.excerpt}>{p.shortDescription}</p>
      </div>
      <div className={styles.projectSide}>
        {p.stage && <StagePill stage={p.stage} />}
        {/* No line at all without openings: a business doesn't need one to be complete. */}
        {!!openCount && (
          <p className={styles.oppLine}>
            {plural(openCount, "open opportunity", "open opportunities")}
          </p>
        )}
      </div>
    </article>
  );
}

export function FounderCard({
  founder: f,
  preview,
}: {
  founder: PublicFounder;
  preview?: boolean;
}) {
  return (
    <article className={styles.card}>
      <div className={styles.founderHead}>
        <Avatar name={f.name} tone={f.avatarTone} imageUrl={f.photoUrl} size={52} />
        <div>
          <h3 className={styles.title}>
            <MaybeLink href={`/founders/${f.slug}`} preview={preview} className={styles.stretched}>
              {f.name}
            </MaybeLink>
          </h3>
          {f.location && (
            <p className={styles.metaItem}>
              <MetaIcon kind="pin" />
              {f.location}
            </p>
          )}
        </div>
      </div>
      <p className={styles.excerpt}>{f.bio}</p>
    </article>
  );
}
