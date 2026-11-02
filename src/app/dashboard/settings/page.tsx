import styles from "@/components/dashboard/Dashboard.module.css";
import {
  ChangeEmailForm,
  ChangePasswordForm,
  DeleteAccountForm,
  PresenceToggle,
} from "@/components/dashboard/SettingsForms";
import { Banner } from "@/components/forms/Field";
import { getDashboard } from "@/lib/data/dashboard";

export const metadata = { title: "Account settings" };

export default async function SettingsPage({ searchParams }: PageProps<"/dashboard/settings">) {
  const d = await getDashboard();
  const { email } = await searchParams;
  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1 className={styles.h1}>Account settings</h1>
        <p className={styles.lead}>Your login, your public presence and your account.</p>
      </div>
      {email === "confirmed" && (
        <Banner tone="info">
          Email change confirmed. If both links have been opened, verify the new address to publish.
        </Banner>
      )}
      <div className={styles.settingsGrid}>
        <section className={styles.panel} aria-labelledby="email-h">
          <h2 id="email-h" className={styles.h2}>
            Email
          </h2>
          <ChangeEmailForm current={d.user.email} />
        </section>
        <section className={styles.panel} aria-labelledby="password-h">
          <h2 id="password-h" className={styles.h2}>
            Password
          </h2>
          <ChangePasswordForm />
        </section>
        {d.setupDone && (
          <section className={styles.panel} aria-labelledby="presence-h">
            <h2 id="presence-h" className={styles.h2}>
              Public presence
            </h2>
            <PresenceToggle hidden={d.presenceHidden} />
          </section>
        )}
        {!d.deletionRequested && (
          <section className={`${styles.panel} ${styles.dangerPanel}`} aria-labelledby="delete-h">
            <h2 id="delete-h" className={styles.h2}>
              Delete account
            </h2>
            <DeleteAccountForm />
          </section>
        )}
      </div>
    </div>
  );
}
