import type { Metadata } from "next";
import Link from "next/link";
import { logOut } from "@/app/(auth)/actions";
import { ResendButton } from "@/components/auth/ResendButton";
import { AppHeader } from "@/components/layout/AppHeader";
import { CopyLink } from "@/components/public/CopyLink";
import { firstName } from "@/lib/content";
import { getWorkspace } from "@/lib/data/founder";
import { publicEnv } from "@/lib/env";
import styles from "./dashboard.module.css";

export const metadata: Metadata = { title: "Dashboard" };

// M1 placeholder: setup status and public links. Full management (lists, edits, pause/close,
// unpublish, Activity) arrives in M3.
export default async function DashboardPage() {
  const ws = await getWorkspace();
  const site = publicEnv().siteUrl;
  const name = firstName(ws.profile.fields.name);
  return (
    <>
      <AppHeader>
        <span className={styles.account}>{ws.user.email}</span>
        <form action={logOut}>
          <button type="submit" className={styles.logout}>
            Log out
          </button>
        </form>
      </AppHeader>
      <main id="main" tabIndex={-1} className={styles.main}>
        <h1 className={styles.title}>{name ? `Welcome, ${name}` : "Welcome"}</h1>
        {!ws.verified && (
          <div className={styles.verify} role="note">
            <p>
              <strong>Verify your email to publish.</strong> We sent a link to {ws.user.email}. You
              can keep editing and saving drafts in the meantime.
            </p>
            <ResendButton />
          </div>
        )}
        {!ws.published ? (
          <section className={styles.setup} aria-labelledby="setup">
            <p className={styles.eyebrow}>Your page isn&rsquo;t public yet</p>
            <h2 id="setup" className={styles.setupTitle}>
              Continue setting up
            </h2>
            <p>Everything you&rsquo;ve entered is saved. It takes a few minutes to finish.</p>
            <Link href="/onboarding" className="btn btn-primary">
              Continue setup <span aria-hidden="true">→</span>
            </Link>
          </section>
        ) : (
          <section className={styles.card} aria-labelledby="public-pages">
            <h2 id="public-pages" className={styles.cardTitle}>
              Your public pages
            </h2>
            <CopyLink url={`${site}/founders/${ws.founderSlug}`} label="Founder profile" />
            {ws.publishedProjectSlug && (
              <CopyLink url={`${site}/projects/${ws.publishedProjectSlug}`} label="Project" />
            )}
            {ws.publishedOpportunitySlug && (
              <CopyLink
                url={`${site}/opportunities/${ws.publishedOpportunitySlug}`}
                label="Opportunity"
              />
            )}
            <p className={styles.note}>
              Editing, pausing and adding more pages from your dashboard is coming next.
            </p>
          </section>
        )}
      </main>
    </>
  );
}
