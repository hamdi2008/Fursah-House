import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/layout/AppHeader";
import { CopyLink } from "@/components/public/CopyLink";
import { firstName } from "@/lib/content";
import { getWorkspace } from "@/lib/data/founder";
import { publicEnv } from "@/lib/env";
import styles from "./published.module.css";

export const metadata: Metadata = { title: "You’re live" };

export default async function PublishedPage({ searchParams }: PageProps<"/onboarding/published">) {
  const { held } = await searchParams;
  const ws = await getWorkspace();
  if (!ws.published || !ws.founderSlug) redirect("/onboarding");
  const site = publicEnv().siteUrl;
  const pages = [
    ws.publishedProjectSlug && {
      label: "Business or project",
      title: ws.project?.fields.name,
      url: `${site}/projects/${ws.publishedProjectSlug}`,
    },
    ws.publishedOpportunitySlug && {
      label: "Opportunity",
      title: ws.opportunity?.fields.title,
      url: `${site}/opportunities/${ws.publishedOpportunitySlug}`,
    },
  ].filter((p): p is { label: string; title: string; url: string } => !!p);

  return (
    <>
      <AppHeader />
      <main id="main" tabIndex={-1} className={styles.main}>
        <span aria-hidden="true" className={styles.glyph}>
          ✓
        </span>
        {held === "1" ? (
          <>
            <h1 className={styles.title}>Thanks, {firstName(ws.profile.fields.name)}.</h1>
            <p className={styles.lead}>
              Your submission needs a quick review before it goes live. We&rsquo;ll email you.
              Anything that didn&rsquo;t need a review is already public.
            </p>
          </>
        ) : (
          <>
            <h1 className={styles.title}>
              You&rsquo;re live, {firstName(ws.profile.fields.name)}.
            </h1>
            <p className={styles.lead}>
              Your pages are public and in Explore. Share your profile link wherever people know
              you.
            </p>
          </>
        )}
        <div className={styles.card}>
          <CopyLink url={`${site}/founders/${ws.founderSlug}`} label="Your founder profile" />
        </div>
        {pages.length > 0 && (
          <ul className={styles.pages}>
            {pages.map((p) => (
              <li key={p.url} className={styles.card}>
                <p className={styles.pageTitle}>
                  <span className={styles.pageLabel}>{p.label}</span> {p.title}
                </p>
                <CopyLink url={p.url} label={`${p.label} page`} />
              </li>
            ))}
          </ul>
        )}
        <Link href="/dashboard" className="btn btn-dark">
          Go to your dashboard <span aria-hidden="true">→</span>
        </Link>
      </main>
    </>
  );
}
