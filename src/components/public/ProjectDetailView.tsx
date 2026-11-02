import { STAGE, STAGES, displayUrl, toneFor } from "@/lib/content";
import type { PublicFounder, PublicOpportunity, PublicProject } from "@/lib/data/public";
import { Avatar, Eyebrow, MaybeLink, MetaIcon, Monogram, StageShape } from "./Bits";
import { OpportunityCard } from "./Cards";
import { Breadcrumbs, KeepExploring } from "./Common";
import { ReportLink } from "./ReportLink";
import { CopyLink } from "./CopyLink";
import styles from "./Detail.module.css";

export function ProjectDetailView({
  project: p,
  founder,
  opportunities,
  siteUrl,
  preview,
}: {
  project: PublicProject;
  founder: PublicFounder;
  opportunities: PublicOpportunity[];
  siteUrl: string;
  preview?: boolean;
}) {
  const stage = STAGE[p.stage];
  return (
    <div className={styles.page}>
      <Breadcrumbs
        back={{ label: "Explore projects", href: "/?tab=projects#explore" }}
        items={[
          { label: founder.name, href: `/founders/${founder.slug}`, color: "var(--yellow)" },
          { label: p.name, color: "var(--cobalt)" },
        ]}
        preview={preview}
      />
      <div className={styles.twoCol}>
        <div className={styles.mainCol}>
          <div className={styles.projectHead}>
            <Monogram name={p.name} tone={toneFor(p.id)} imageUrl={p.logoUrl} size={72} />
            <div>
              <Eyebrow>Project</Eyebrow>
              <h1 className={styles.h1}>{p.name}</h1>
            </div>
          </div>
          <p className={styles.lede}>{p.shortDescription}</p>
          {(p.category || p.location || p.websiteUrl) && (
            <p className={styles.metaRow}>
              {p.category && <span className={styles.metaItem}>{p.category}</span>}
              {p.location && (
                <span className={styles.metaItem}>
                  <MetaIcon kind="pin" />
                  {p.location}
                </span>
              )}
              {p.websiteUrl &&
                (preview ? (
                  <span className={styles.metaItem}>{displayUrl(p.websiteUrl)} ↗</span>
                ) : (
                  <a
                    href={p.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.inlineLink}
                  >
                    {displayUrl(p.websiteUrl)} <span aria-hidden="true">↗</span>
                    <span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                ))}
            </p>
          )}

          <section
            className={styles.stageTile}
            style={{ background: stage.soft }}
            aria-labelledby="stage-h"
          >
            <StageShape stage={p.stage} size="large" />
            <div>
              <h2 id="stage-h" className={styles.stageEyebrow}>
                Stage
              </h2>
              <p className={styles.stageName}>{p.stage}</p>
              <p className={styles.stageMeaning}>{stage.meaning}</p>
            </div>
          </section>
          <details className={styles.stageKey}>
            <summary>What the stages mean</summary>
            <ul>
              {STAGES.map((s) => (
                <li key={s}>
                  <StageShape stage={s} />
                  <span>
                    <strong>{s}</strong> · {STAGE[s].meaning}
                    {s === p.stage && <span className={styles.thisOne}> (this project)</span>}
                  </span>
                </li>
              ))}
            </ul>
          </details>

          {p.about && (
            <section className={styles.about} aria-labelledby="about-h">
              <h2 id="about-h" className={styles.h2}>
                About {p.name}
              </h2>
              {p.about.split(/\n{2,}/).map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </section>
          )}
        </div>

        <div className={styles.sideCol}>
          <aside className={styles.respond} aria-label="Built by">
            <Eyebrow>Built by</Eyebrow>
            <div className={styles.personHead}>
              <Avatar
                name={founder.name}
                tone={founder.avatarTone}
                imageUrl={founder.photoUrl}
                size={48}
              />
              <div>
                <p className={styles.personName}>{founder.name}</p>
                {founder.location && <p className={styles.small}>{founder.location}</p>}
              </div>
            </div>
            <p className={styles.personText}>{founder.bio}</p>
            <MaybeLink
              href={`/founders/${founder.slug}`}
              preview={preview}
              className={styles.cardLink}
            >
              View profile <span aria-hidden="true">→</span>
            </MaybeLink>
            <div className={styles.respondShare}>
              <CopyLink
                url={`${siteUrl}/projects/${p.slug}`}
                label="Share this project"
                disabled={preview}
              />
            </div>
          </aside>
        </div>
      </div>

      {opportunities.length > 0 && (
        <section className={styles.section} aria-labelledby="involved">
          <div className={styles.sectionHead}>
            <h2 id="involved" className={styles.h2}>
              Get involved with {p.name}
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
      {!preview && <KeepExploring />}
      {!preview && <ReportLink kind="project" id={p.id} />}
    </div>
  );
}
