import type { Metadata } from "next";
import styles from "@/components/admin/Admin.module.css";
import { formatWhen, PageHead, Panel } from "@/components/admin/Bits";
import { Invitations, RegistrationForm } from "@/components/admin/Invitations";
import { SettingsForm, SignOutOthers } from "@/components/admin/SettingsForm";
import { getActivity, getRegistration, getSettings } from "@/lib/admin/data";
import { publicEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Settings & Activity" };

export default async function AdminSettingsPage() {
  const [settings, activity, registration] = await Promise.all([
    getSettings(),
    getActivity(200),
    getRegistration(),
  ]);
  return (
    <>
      <PageHead
        title="Settings & Activity"
        lead="Registration, invitations, alerts, safeguards, security and the admin record."
      />
      <div className={styles.twoCol}>
        <div className={styles.stack}>
          <Panel
            title="Activity history"
            aside={
              <a href="/admin/activity.csv" className="btn btn-dark" download>
                Download CSV
              </a>
            }
          >
            <p className={styles.note} style={{ marginBottom: 12 }}>
              Every admin action, sign-in and settings change, newest first. Times are in UTC. The
              record can&rsquo;t be edited or deleted.
            </p>
            {activity.length === 0 ? (
              <p className={styles.muted}>No activity yet.</p>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">Action</th>
                    <th scope="col">Reason</th>
                    <th scope="col">Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {activity.map((a) => (
                    <tr key={a.id}>
                      <td>{formatWhen(a.at)}</td>
                      <td data-label="Action">
                        <strong>{a.action}</strong>
                        {a.target_label && <div className={styles.small}>{a.target_label}</div>}
                      </td>
                      <td data-label="Reason">
                        {a.reason ?? "—"}
                        {a.internal_note && (
                          <div className={styles.small}>Internal: {a.internal_note}</div>
                        )}
                      </td>
                      <td data-label="Outcome">{a.outcome ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
        <div className={styles.stack}>
          <Panel title="Founder registration">
            <RegistrationForm open={registration.open} />
          </Panel>
          <Panel title="Invitations">
            <Invitations invitations={registration.invitations} siteUrl={publicEnv().siteUrl} />
          </Panel>
          <Panel title="Settings">
            <SettingsForm settings={settings} alertEmail={process.env.ADMIN_ALERT_EMAIL ?? ""} />
          </Panel>
          <Panel title="Security">
            <SignOutOthers />
          </Panel>
        </div>
      </div>
    </>
  );
}
