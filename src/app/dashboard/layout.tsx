import { formatDate } from "@/lib/content";
import type { Metadata } from "next";
import Link from "next/link";
import { CancelDeletionButton } from "@/components/dashboard/Controls";
import { AccountMenu } from "@/components/dashboard/AccountMenu";
import { DashNav } from "@/components/dashboard/DashNav";
import styles from "@/components/dashboard/Dashboard.module.css";
import { AppHeader } from "@/components/layout/AppHeader";
import { getDashboard } from "@/lib/data/dashboard";
import { publicEnv } from "@/lib/env";
import { NOINDEX } from "@/lib/seo";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Dashboard", robots: NOINDEX };

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const [d, viewer] = await Promise.all([getDashboard(), getViewer()]);
  const isPublic =
    d.setupDone &&
    !!d.slug &&
    !d.presenceHidden &&
    !d.restricted &&
    !d.profile.removed &&
    !d.deletionRequested;
  const publicUrl = isPublic ? `${publicEnv().siteUrl}/founders/${d.slug}` : null;
  return (
    <>
      <AppHeader>
        {publicUrl && (
          <a
            href={publicUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.headerLink}
          >
            View public profile <span aria-hidden="true">↗</span>
          </a>
        )}
        <AccountMenu
          email={d.user.email}
          name={d.profile.draft.fields.name}
          tone={d.avatarTone}
          photoUrl={d.profile.photoUrl}
          publicUrl={publicUrl}
          admin={viewer?.admin ?? false}
        />
      </AppHeader>
      <main id="main" tabIndex={-1} className={styles.main}>
        {d.deletionRequested && (
          <div className={styles.alert} role="note">
            <p>
              <strong>You asked us to delete your account.</strong> Your public pages have been
              taken down.{" "}
              {d.deletionDate
                ? `It will be permanently deleted on ${formatDate(d.deletionDate)}. Until then, you can change your mind.`
                : "Until it’s permanently deleted, you can change your mind."}
            </p>
            <CancelDeletionButton />
          </div>
        )}
        {d.profile.removed && !d.restricted && (
          <div className={styles.alert} role="note">
            <p>
              <strong>Fursah House removed your profile.</strong> Your profile, businesses, projects
              and opportunities are hidden. You can still edit; nothing shows until it&rsquo;s
              restored. We&rsquo;ve emailed you the reason.{" "}
              <Link href={`/dashboard/reconsider/${d.profile.removed.decisionId}`}>
                {d.profile.removed.appealStatus
                  ? "See your reconsideration request"
                  : "Ask us to reconsider"}
              </Link>
            </p>
          </div>
        )}
        {d.restricted && (
          <div className={styles.alert} role="note">
            <p>
              <strong>Your account is restricted.</strong> Your pages are hidden and you can&rsquo;t
              publish right now. We&rsquo;ve emailed you the reason.{" "}
              {d.restriction && (
                <Link href={`/dashboard/reconsider/${d.restriction.decisionId}`}>
                  {d.restriction.appealStatus
                    ? "See your reconsideration request"
                    : "Ask us to reconsider"}
                </Link>
              )}
            </p>
          </div>
        )}
        {d.presenceHidden && !d.deletionRequested && (
          <div className={styles.notice} role="note">
            <p>
              <strong>Your public pages are hidden.</strong> Nothing is deleted.{" "}
              <Link href="/dashboard/settings">Show them again in Account settings</Link>.
            </p>
          </div>
        )}
        <DashNav />
        {children}
      </main>
    </>
  );
}
