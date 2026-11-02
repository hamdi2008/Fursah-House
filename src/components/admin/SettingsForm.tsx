"use client";

import { useActionState, useState, useTransition } from "react";
import { updateSettings, type SettingsState } from "@/app/admin/actions";
import { signOutOtherSessions } from "@/app/admin/signin/actions";
import styles from "./Admin.module.css";

type Settings = {
  alert_mode: string;
  daily_summary: boolean;
  hold_suspicious_links: boolean;
  merge_duplicate_reports: boolean;
};

export function SettingsForm({ settings, alertEmail }: { settings: Settings; alertEmail: string }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(updateSettings, {});
  return (
    <form action={action} className={styles.form}>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Email alerts</legend>
        <p className={styles.note}>
          Sent to {alertEmail || "no address yet (set ADMIN_ALERT_EMAIL)"}. Alerts contain a link
          only, never report text or founder details.
        </p>
        <label className={styles.radio}>
          <input
            type="radio"
            name="alert_mode"
            value="important"
            defaultChecked={settings.alert_mode !== "all"}
          />
          <span>Important reports only (suspected fraud, or several reports in a day)</span>
        </label>
        <label className={styles.radio}>
          <input
            type="radio"
            name="alert_mode"
            value="all"
            defaultChecked={settings.alert_mode === "all"}
          />
          <span>Every new report</span>
        </label>
        <label className={styles.check}>
          <input type="checkbox" name="daily_summary" defaultChecked={settings.daily_summary} />
          Daily summary when something is waiting
        </label>
      </fieldset>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Safeguards</legend>
        <label className={styles.check}>
          <input
            type="checkbox"
            name="hold_suspicious_links"
            defaultChecked={settings.hold_suspicious_links}
          />
          Hold publications with suspicious links for review
        </label>
        <label className={styles.check}>
          <input
            type="checkbox"
            name="merge_duplicate_reports"
            defaultChecked={settings.merge_duplicate_reports}
          />
          Merge repeat reports from the same visitor within 24 hours
        </label>
      </fieldset>
      <p role="status" className="status-text">
        {state.message}
      </p>
      <div>
        <button type="submit" className="btn btn-dark" disabled={pending}>
          {pending ? "Saving…" : "Save settings"}
        </button>
      </div>
    </form>
  );
}

export function SignOutOthers() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <div className={styles.form}>
      <p className={styles.note}>
        Ends every other admin session for your account, for example on a lost device. This session
        stays signed in.
      </p>
      <div>
        <button
          type="button"
          className={`btn ${styles.outlineBtn}`}
          disabled={pending}
          onClick={() => start(async () => setMessage((await signOutOtherSessions()).message))}
        >
          Sign out other sessions
        </button>
      </div>
      <p role="status" className="status-text">
        {message}
      </p>
    </div>
  );
}
