import Link from "next/link";
import { ResendButton } from "@/components/auth/ResendButton";
import { Badge } from "@/components/dashboard/Badge";
import {
  CopyLinkButton,
  NewOpportunityButton,
  NewProjectButton,
} from "@/components/dashboard/Controls";
import styles from "@/components/dashboard/Dashboard.module.css";
import { firstName, plural } from "@/lib/content";
import {
  activityWindowStart,
  getDashboard,
  getStats,
  totals,
  type StatRow,
} from "@/lib/data/dashboard";
import { attentionItems, opportunityTitle, projectTitle } from "@/lib/dashboardItems";
import { publicEnv } from "@/lib/env";

export default async function DashboardOverview() {
  const [d, stats] = await Promise.all([getDashboard(), getStats()]);
  const since = activityWindowStart();
  const recent = stats.filter((s) => s.day >= since);
  const sum = (type: StatRow["type"]) => totals(recent.filter((s) => s.type === type));
  const last30 = {
    founder: sum("founder"),
    project: sum("project"),
    opportunity: sum("opportunity"),
  };
  const site = publicEnv().siteUrl;
  const name = firstName(d.profile.draft.fields.name);
  const live =
    d.setupDone && !d.presenceHidden && !d.restricted && !d.profile.removed && !d.deletionRequested;

  // Held first publications aren't public yet; removed items aren't public at all.
  const liveProjects = d.projects.filter(
    (p) => p.publication === "published" && p.held !== "first" && !p.removed,
  );
  const liveOpps = d.opportunities.filter(
    (o) => o.publication === "published" && o.held !== "first" && !o.removed,
  );
  const openOpps = liveOpps.filter((o) => o.status === "open");
  const drafts = [...d.projects, ...d.opportunities].filter(
    (x) => x.publication === "never",
  ).length;
  const attention = attentionItems(d);

  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1 className={styles.h1}>{name ? `Welcome back, ${name}` : "Welcome"}</h1>
        <p className={styles.lead}>Here&rsquo;s what&rsquo;s on your page and what needs you.</p>
      </div>

      {!d.verified && (
        <div className={styles.notice} role="note">
          <p>
            <strong>Verify your email to publish.</strong> We sent a link to {d.user.email}. You can
            keep editing and saving drafts in the meantime.
          </p>
          <ResendButton />
        </div>
      )}

      {!d.setupDone ? (
        <section className={styles.setup} aria-labelledby="setup-h">
          <p className={styles.setupEyebrow}>Your page isn&rsquo;t public yet</p>
          <h2 id="setup-h" className={styles.setupTitle}>
            {d.onboardingStep > 1 ? `Continue from step ${d.onboardingStep}` : "Finish setting up"}
          </h2>
          <p>Everything you&rsquo;ve entered is saved. It takes a few minutes to finish.</p>
          <Link href="/onboarding" className="btn btn-primary">
            Continue setup <span aria-hidden="true">→</span>
          </Link>
        </section>
      ) : (
        <>
          <ul className={styles.counts} aria-label="Summary">
            <li className={styles.count}>
              <span className={`${styles.countNum} ${styles.numCobalt}`}>
                {liveProjects.length}
              </span>
              <span>
                <span className={styles.countLabel}>Businesses & Projects</span>
                <span className={styles.countSub}>
                  {d.projects.filter((p) => p.publication === "never").length} drafts
                </span>
              </span>
            </li>
            <li className={styles.count}>
              <span className={`${styles.countNum} ${styles.numCoral}`}>{openOpps.length}</span>
              <span>
                <span className={styles.countLabel}>Open opportunities</span>
                <span className={styles.countSub}>
                  {liveOpps.length - openOpps.length} paused or closed
                </span>
              </span>
            </li>
            <li className={styles.count}>
              <span className={`${styles.countNum} ${styles.numYellow}`}>{drafts}</span>
              <span>
                <span className={styles.countLabel}>Drafts</span>
                <span className={styles.countSub}>Not public yet</span>
              </span>
            </li>
          </ul>

          <section aria-labelledby="last30-h">
            <div className={styles.statsHead}>
              <h2 id="last30-h" className={styles.h2}>
                Last 30 days
              </h2>
              <Link href="/dashboard/activity" className={styles.smallLink}>
                See each page in Activity <span aria-hidden="true">→</span>
              </Link>
            </div>
            <ul className={styles.stats}>
              <Stat
                num={last30.founder.views}
                label="Profile views"
                sub={plural(last30.founder.visitors, "visitor", "visitors")}
              />
              <Stat
                num={last30.project.views}
                label="Business & project views"
                sub={plural(last30.project.visitors, "visitor", "visitors")}
              />
              <Stat
                num={last30.opportunity.views}
                label="Opportunity views"
                sub={plural(last30.opportunity.visitors, "visitor", "visitors")}
              />
              <Stat
                num={last30.opportunity.respondClicks}
                label="Respond clicks"
                sub="Clicks, not confirmed contacts"
              />
            </ul>
          </section>

          <div className={styles.overviewGrid}>
            <div className={styles.stack}>
              <section aria-labelledby="add-h">
                <h2 id="add-h" className={styles.h2}>
                  Add something new
                </h2>
                <div className={styles.quick}>
                  <NewProjectButton className={styles.quickBtn} label="+ Add Business or Project" />
                  <NewOpportunityButton className={styles.quickBtn} label="+ Post Opportunity" />
                  <Link href="/dashboard/profile" className={styles.quickBtn}>
                    + Edit profile
                  </Link>
                </div>
              </section>
              <section className={styles.panel} aria-labelledby="attention-h">
                <h2 id="attention-h" className={styles.h2}>
                  Needs your attention
                </h2>
                {attention.length === 0 ? (
                  <p className={styles.muted}>
                    Nothing right now. Drafts, paused opportunities and unpublished changes will
                    show up here.
                  </p>
                ) : (
                  <ul className={styles.attention}>
                    {attention.map((a) => (
                      <li key={a.key} className={styles.attentionItem}>
                        <Badge kind={a.badge} />
                        <span className={styles.attentionText}>
                          <span className={styles.attentionTitle}>{a.title}</span>
                          <span className={styles.attentionNote}>{a.note}</span>
                        </span>
                        <Link href={a.href} className={styles.smallLink}>
                          {a.action}
                          <span className="visually-hidden">: {a.title}</span>{" "}
                          <span aria-hidden="true">→</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <section className={styles.panel} aria-labelledby="pages-h">
              <h2 id="pages-h" className={styles.h2}>
                Your public pages
              </h2>
              {!live ? (
                <p className={styles.muted}>Your pages aren&rsquo;t public right now.</p>
              ) : (
                <>
                  <ul className={styles.pages}>
                    <PageRow
                      kind="Founder Profile"
                      color="var(--yellow)"
                      title={d.profile.published?.name ?? ""}
                      url={`${site}/founders/${d.slug}`}
                    />
                    {liveProjects.map((p) => (
                      <PageRow
                        key={p.id}
                        kind="Business or project"
                        color="var(--cobalt)"
                        title={p.published?.name ?? projectTitle(p)}
                        url={`${site}/projects/${p.slug}`}
                      />
                    ))}
                    {liveOpps.map((o) => (
                      <PageRow
                        key={o.id}
                        kind={`Opportunity · ${o.status[0].toUpperCase()}${o.status.slice(1)}`}
                        color="var(--coral)"
                        title={o.published?.title ?? opportunityTitle(o)}
                        url={`${site}/opportunities/${o.slug}`}
                      />
                    ))}
                  </ul>
                  <p className={styles.muted}>
                    Edits you publish update these pages and their Explore cards.
                  </p>
                </>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function PageRow({
  kind,
  color,
  title,
  url,
}: {
  kind: string;
  color: string;
  title: string;
  url: string;
}) {
  return (
    <li className={styles.pageRow}>
      <span aria-hidden="true" className={styles.pageDot} style={{ background: color }} />
      <span className={styles.pageText}>
        <span className={styles.pageKind}>{kind}</span>
        <span className={styles.pageTitle}>{title}</span>
      </span>
      <CopyLinkButton url={url} />
      <a href={url} target="_blank" rel="noopener noreferrer" className={styles.rowBtn}>
        View<span className="visually-hidden"> {title} (opens in a new tab)</span>{" "}
        <span aria-hidden="true">↗</span>
      </a>
    </li>
  );
}

function Stat({ num, label, sub }: { num: number; label: string; sub: string }) {
  return (
    <li className={styles.stat}>
      <span className={styles.statNum}>{num}</span>
      <span className={styles.statLabel}>{label}</span>
      <span className={styles.statSub}>{sub}</span>
    </li>
  );
}
