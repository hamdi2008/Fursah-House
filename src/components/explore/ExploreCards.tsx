import Link from "next/link";
import { CATEGORY_STYLE, firstSentence, formatDate, plural, toneFor } from "@/lib/content";
import type { ExploreItem } from "@/lib/data/explore";
import { Avatar, CategoryTag, MetaIcon, Monogram, StagePill } from "@/components/public/Bits";
import { opportunityLocation } from "@/components/public/Cards";
import styles from "./Explore.module.css";

/** Explore cards: the whole card is one link (the title), with a founder footer. */
export function ExploreCard({ item }: { item: ExploreItem }) {
  if (item.kind === "opportunity") {
    const o = item.opportunity;
    const loc = opportunityLocation(o);
    return (
      <article className={styles.card}>
        <div className={styles.cardTop}>
          <CategoryTag category={o.category} />
        </div>
        <h3 className={styles.cardTitle}>
          <Link href={`/opportunities/${o.slug}`} className={styles.stretched}>
            {o.title}
          </Link>
        </h3>
        <p className={styles.cardText}>{firstSentence(o.what)}</p>
        <div className={styles.receive} style={{ background: CATEGORY_STYLE[o.category]?.soft }}>
          <p className={styles.receiveLabel}>You receive · {o.compensation}</p>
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
                Closes {formatDate(o.deadline)}
              </span>
            )}
          </p>
        )}
        <CardFooter
          avatar={<Avatar name={item.founderName} tone={item.founderTone} size={34} />}
          title={item.founderName}
          sub={o.project?.name ?? "Founder opportunity"}
        />
      </article>
    );
  }

  if (item.kind === "founder") {
    const f = item.founder;
    return (
      <article className={styles.card}>
        <div className={styles.founderHead}>
          <Avatar name={f.name} tone={f.avatarTone} imageUrl={f.photoUrl} size={52} />
          <div>
            <h3 className={styles.cardTitle}>
              <Link href={`/founders/${f.slug}`} className={styles.stretched}>
                {f.name}
              </Link>
            </h3>
            {f.location && (
              <p className={styles.metaItem}>
                <MetaIcon kind="pin" />
                {f.location}
              </p>
            )}
          </div>
        </div>
        <p className={styles.cardText}>{f.bio}</p>
        {item.projects.length > 0 && (
          <div className={styles.building}>
            <p className={styles.buildingLabel}>Building</p>
            <ul className={styles.projectChips}>
              {item.projects.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        )}
        <CardFooter
          title={
            item.openCount
              ? plural(item.openCount, "open opportunity", "open opportunities")
              : "See what they’re building"
          }
          sub="View profile"
        />
      </article>
    );
  }

  const p = item.project;
  return (
    <article className={styles.card}>
      <div className={styles.founderHead}>
        <Monogram name={p.name} tone={toneFor(p.id)} imageUrl={p.logoUrl} size={48} />
        <div>
          <h3 className={styles.cardTitle}>
            <Link href={`/projects/${p.slug}`} className={styles.stretched}>
              {p.name}
            </Link>
          </h3>
          {(p.category || p.location) && (
            <p className={styles.metaItem}>
              {[p.category, p.location].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      </div>
      <p className={styles.cardText}>{p.shortDescription}</p>
      <div>
        <StagePill stage={p.stage} />
      </div>
      <CardFooter
        avatar={<Avatar name={item.founderName} tone={item.founderTone} size={34} />}
        title={item.founderName}
        sub={
          item.openCount
            ? plural(item.openCount, "open opportunity", "open opportunities")
            : "Founder"
        }
      />
    </article>
  );
}

function CardFooter({
  avatar,
  title,
  sub,
}: {
  avatar?: React.ReactNode;
  title: string;
  sub: string;
}) {
  return (
    <div className={styles.cardFooter}>
      {avatar}
      <span className={styles.footerText}>
        <span className={styles.footerTitle}>{title}</span>
        <span className={styles.footerSub}>{sub}</span>
      </span>
      <span aria-hidden="true" className={styles.arrow}>
        →
      </span>
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className={`${styles.card} ${styles.skeleton}`} aria-hidden="true">
      <span className={styles.skelBar} style={{ width: "34%" }} />
      <span className={styles.skelBar} style={{ width: "86%", height: 18 }} />
      <span className={styles.skelBar} style={{ width: "70%" }} />
      <span className={styles.skelBlock} />
      <span className={styles.skelBar} style={{ width: "50%" }} />
    </div>
  );
}
