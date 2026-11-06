"use client";

import type { SaveStatus } from "@/lib/useAutosave";
import styles from "./Onboarding.module.css";

const TEXT: Record<SaveStatus, string> = {
  idle: "All changes saved",
  saved: "Saved",
  saving: "Saving…",
  error: "Couldn’t save",
  too_long: "Too long to save",
  signed_out: "You’ve been signed out",
  conflict: "Changed elsewhere",
};

/** Header save status, announced politely to screen readers. */
export function SaveIndicator({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  return (
    <div className={styles.saveIndicator}>
      <span role="status" aria-live="polite" className={styles.saveText}>
        <span aria-hidden="true" className={`${styles.saveDot} ${styles[`dot_${status}`]}`} />
        {TEXT[status]}
      </span>
      {status === "error" && (
        <button type="button" className={styles.retry} onClick={onRetry}>
          Retry
        </button>
      )}
      {status === "signed_out" && (
        <a className={styles.retry} href="/login?next=/onboarding">
          Log in again
        </a>
      )}
    </div>
  );
}
