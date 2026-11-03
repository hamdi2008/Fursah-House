import { CATEGORY_STYLE, COMPENSATION, firstName, formatDate, toneFor } from "@/lib/content";
import type { PublicFounder, PublicOpportunity } from "@/lib/data/public";
import {
  Avatar,
  CategoryTag,
  CompensationPill,
  Eyebrow,
  MaybeLink,
  MetaIcon,
  Monogram,
  StagePill,
  StatusPill,
} from "./Bits";
import { OpportunityCard, opportunityLocation } from "./Cards";
import { Breadcrumbs, KeepExploring } from "./Common";
import { ReportLink } from "./ReportLink";
import { MobileRespondBar } from "./MobileRespondBar";
import { RespondCard } from "./RespondCard";
import { ViewTracker } from "./ViewTracker";
import styles from "./Detail.module.css";

const QUESTIONS = [
  { q: "What is the opportunity?", key: "what", tone: styles.num0 },
  { q: "What does participation involve?", key: "involve", tone: styles.num1 },
  { q: "What does someone receive or gain?", key: "gain", tone: styles.num2 },
] as const;

export function OpportunityDetailView({
  opportunity: o,
  founder,
  more = [],
  siteUrl,
  preview,
}: {
  opportunity: PublicOpportunity;
  founder: PublicFounder;
  more?: PublicOpportunity[];
  siteUrl: string;
  preview?: boolean;
}) {
  const first = firstName(founder.name);
  const loc = opportunityLocation(o);
  const soft = CATEGORY_STYLE[o.category]?.soft ?? "#F4EDE0";
  const crumbs = [
    { label: founder.name, href: `/founders/${founder.slug}`, color: "var(--yellow)" },
    ...(o.project
      ? [{ label: o.project.name, href: `/projects/${o.project.slug}`, color: "var(--cobalt)" }]
      : []),
    { label: "Opportunity", color: "var(--coral)" },
  ];

  return (
    <div className={styles.page}>
      <Breadcrumbs
        back={{ label: "Explore opportunities", href: "/?tab=opportunities#explore" }}
        items={crumbs}
        preview={preview}
      />

      <div className={styles.twoCol}>
        <div className={styles.mainCol}>
          {o.status !== "open" && (
            <div className={styles.statusBanner} role="note">
              <StatusPill status={o.status} />
              <p>
                <strong>
                  {o.status === "paused" ? "Responses are paused." : "This opportunity has closed."}
                </strong>{" "}
                {o.status === "paused"
                  ? `${first} has stopped taking responses for now. This page stays up, so you can check back later.`
                  : `${first} is no longer taking responses. The details stay here for reference.`}
              </p>
            </div>
          )}
          <div className={styles.tags}>
            {o.category && <CategoryTag category={o.category} />}
            <StatusPill status={o.status} />
          </div>
          <h1 className={styles.h1}>{o.title}</h1>
          <p className={styles.metaRow}>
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
            <span className={styles.sharedBy}>
              {"Shared by "}
              <MaybeLink
                href={`/founders/${founder.slug}`}
                preview={preview}
                className={styles.inlineLink}
              >
                {founder.name}
              </MaybeLink>
              {o.project && (
                <>
                  {" for "}
                  <MaybeLink
                    href={`/projects/${o.project.slug}`}
                    preview={preview}
                    className={styles.inlineLink}
                  >
                    {o.project.name}
                  </MaybeLink>
                </>
              )}
            </span>
          </p>

          <ol className={styles.answers}>
            {QUESTIONS.map((x, i) => (
              <li
                key={x.key}
                className={styles.answer}
                style={i === 2 ? { background: soft } : undefined}
              >
                <span className={`${styles.answerNum} ${x.tone}`} aria-hidden="true">
                  0{i + 1}
                </span>
                <div className={styles.answerBody}>
                  <h2 className={styles.answerQ}>{x.q}</h2>
                  <p className={styles.answerA}>{o[x.key]}</p>
                  {i === 2 && o.compensation && (
                    <div className={styles.compensation}>
                      <p className={styles.compHead}>
                        <span className={styles.compLabel}>Compensation</span>
                        <CompensationPill compensation={o.compensation} />
                      </p>
                      <p className={styles.compDef}>{COMPENSATION[o.compensation].definition}</p>
                      <p className={styles.small}>
                        Fursah House doesn&rsquo;t set, hold or guarantee any payment, ownership or
                        other benefit. Confirm terms directly with {first}.
                      </p>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className={styles.sideCol}>
          <RespondCard
            opportunity={o}
            founderName={founder.name}
            shareUrl={`${siteUrl}/opportunities/${o.slug}`}
            preview={preview}
          />
        </div>
      </div>

      <section className={styles.section} aria-labelledby="behind">
        <h2 id="behind" className={styles.h2}>
          Who&rsquo;s behind this
        </h2>
        <div className={styles.behind}>
          <article className={styles.personCard}>
            <div className={styles.personHead}>
              <Avatar
                name={founder.name}
                tone={founder.avatarTone}
                imageUrl={founder.photoUrl}
                size={52}
              />
              <div>
                <Eyebrow>Founder</Eyebrow>
                <p className={styles.personName}>{founder.name}</p>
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
          </article>
          {o.project && (
            <article className={styles.personCard}>
              <div className={styles.personHead}>
                <Monogram name={o.project.name} tone={toneFor(o.project.id)} size={52} />
                <div>
                  <Eyebrow>Project</Eyebrow>
                  <p className={styles.personName}>{o.project.name}</p>
                </div>
              </div>
              <p className={styles.personText}>{o.project.shortDescription}</p>
              <div>
                <StagePill stage={o.project.stage} />
              </div>
              <MaybeLink
                href={`/projects/${o.project.slug}`}
                preview={preview}
                className={styles.cardLink}
              >
                View project <span aria-hidden="true">→</span>
              </MaybeLink>
            </article>
          )}
        </div>
      </section>

      {more.length > 0 && (
        <section className={styles.section} aria-labelledby="more">
          <h2 id="more" className={styles.h2}>
            More from {first}
          </h2>
          <div className={styles.cardGrid}>
            {more.map((m) => (
              <OpportunityCard key={m.id} opportunity={m} preview={preview} />
            ))}
          </div>
        </section>
      )}

      {!preview && <KeepExploring />}
      {!preview && <ReportLink kind="opportunity" id={o.id} />}
      {!preview && <MobileRespondBar opportunity={o} />}
      {!preview && <ViewTracker kind="opportunity" id={o.id} />}
    </div>
  );
}
