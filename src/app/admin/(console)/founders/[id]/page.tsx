import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "@/components/admin/Admin.module.css";
import { Badge, formatWhen, PageHead, Panel, VisBadge } from "@/components/admin/Bits";
import {
  DecisionsPanel,
  Field,
  HoldNotice,
  ReportsPanel,
  TextUrl,
} from "@/components/admin/Detail";
import { AccountActions } from "@/components/admin/ModerationActions";
import { getAdminData, getDecisions } from "@/lib/admin/data";
import type { Tables } from "@/lib/supabase/database.types";

export const metadata: Metadata = { title: "Founder" };

function Profile({ r }: { r: Tables<"founder_profile_revisions"> }) {
  return (
    <div className={styles.content}>
      <p className={styles.contentLabel}>Profile</p>
      <h3>{r.name}</h3>
      <p>{r.bio}</p>
      <dl className={styles.kv}>
        <Field label="Location">{r.location}</Field>
        <Field label="Website">
          <TextUrl value={r.website_url} />
        </Field>
        <Field label="Social">
          <TextUrl value={r.social_url} />
        </Field>
      </dl>
    </div>
  );
}

export default async function AdminFounderPage({ params }: PageProps<"/admin/founders/[id]">) {
  const { id } = await params;
  const data = await getAdminData();
  const founder = data.founders.find((f) => f.id === id);
  if (!founder) notFound();
  const items = [...data.projects, ...data.opportunities].filter((i) => i.founderId === id);
  const decisions = await getDecisions("founder", id);
  const removedItems = items.filter((i) => i.removed).length;
  return (
    <>
      <PageHead
        back={{ href: "/admin/founders", label: "Founders" }}
        eyebrow="Founder"
        title={founder.name}
        badges={
          <>
            <VisBadge v={founder.visibility} />
            {founder.held === "changes" && <Badge tone="review">Profile changes in review</Badge>}
            {founder.isAdmin && <Badge tone="source">Your admin account</Badge>}
          </>
        }
      />
      <div className={styles.detail}>
        <div className={styles.stack}>
          <Panel title="Account">
            <dl className={styles.kv}>
              <Field label="Email">{founder.email}</Field>
              <Field label="Email verified">{founder.verified ? "Yes" : "No"}</Field>
              <Field label="Account">{founder.restricted ? "Restricted" : "Active"}</Field>
              <Field label="Signed up">{formatWhen(founder.createdAt)}</Field>
              <Field label="Last sign-in">{formatWhen(founder.lastSignInAt)}</Field>
              <Field label="Presence">
                {founder.deletionRequested
                  ? "Deletion requested"
                  : founder.presenceHidden
                    ? "Hidden by founder"
                    : "Shown"}
              </Field>
            </dl>
          </Panel>
          <Panel title="Published profile">
            {founder.profile ? (
              <Profile r={founder.profile} />
            ) : (
              <p className={styles.muted}>No published profile. Drafts stay private.</p>
            )}
            {founder.visibility.tone === "public" && founder.slug && (
              <p style={{ marginTop: 16 }}>
                <Link href={`/founders/${founder.slug}`} target="_blank" rel="noopener noreferrer">
                  View public page <span aria-hidden="true">↗</span>
                  <span className="visually-hidden"> (opens in a new tab)</span>
                </Link>
              </p>
            )}
          </Panel>
          {founder.heldProfile && (
            <Panel title="Profile waiting for review">
              <HoldNotice data={data} type="founder_profile" id={id} />
              <div style={{ marginTop: 12 }}>
                <Profile r={founder.heldProfile} />
              </div>
            </Panel>
          )}
          <Panel title="Projects and opportunities">
            {items.length === 0 ? (
              <p className={styles.muted}>None yet.</p>
            ) : (
              <ul className={styles.feed}>
                {items.map((i) => (
                  <li key={i.id}>
                    <p className={styles.feedTitle}>
                      <Link
                        href={`/admin/${i.kind === "project" ? "projects" : "opportunities"}/${i.id}`}
                      >
                        {i.name}
                      </Link>
                    </p>
                    <p className={styles.feedMeta}>
                      {i.kind === "project" ? "Project" : "Opportunity"} ·{" "}
                      <VisBadge v={i.visibility} />
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <ReportsPanel data={data} type="founder" id={id} />
          <DecisionsPanel decisions={decisions} />
        </div>
        <Panel title="Account actions">
          <AccountActions founder={founder} removedItems={removedItems} />
          <p className={styles.note}>
            Removing the profile hides it and the founder&rsquo;s items but leaves the account
            active. Restrict only when the account itself is the problem. Both email the founder.
          </p>
        </Panel>
      </div>
    </>
  );
}
