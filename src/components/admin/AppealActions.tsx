"use client";

import { useEffect, useId, useRef, useState } from "react";
import { resolveAppeal, startAppealReview } from "@/app/admin/actions";
import { useAction } from "@/components/dashboard/Controls";
import styles from "./Admin.module.css";

type Outcome = "upheld" | "reversed";

/**
 * Start review (immediate), then Uphold or Reverse, each with a reason sent to the founder.
 * Reverse is unavailable when a newer decision has replaced the one being reconsidered.
 */
export function AppealActions({
  appealId,
  status,
  canReverse,
  reverseEffects,
}: {
  appealId: string;
  status: string;
  canReverse: boolean;
  reverseEffects: string[];
}) {
  const { run, pending, error } = useAction();
  const [dialog, setDialog] = useState<Outcome | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (dialog && !d.open) d.showModal();
    else if (!dialog && d.open) d.close();
  }, [dialog]);

  if (status === "upheld" || status === "reversed")
    return <p className={styles.note}>This request has been decided.</p>;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!dialog) return;
    if (!reason.trim()) {
      setMissing(true);
      document.getElementById(`${id}-reason`)?.focus();
      return;
    }
    const outcome = dialog;
    run(
      () => resolveAppeal(appealId, outcome, reason, note),
      outcome === "upheld"
        ? "Decision upheld. The founder is emailed."
        : "Decision reversed. The founder is emailed.",
      () => setDialog(null),
    );
  }

  return (
    <div className={styles.actions}>
      {status === "received" && (
        <button
          type="button"
          className="btn btn-dark"
          disabled={pending}
          onClick={() => run(() => startAppealReview(appealId), "Review started.")}
        >
          Start review
        </button>
      )}
      <button
        type="button"
        className={`btn ${styles.outlineBtn}`}
        onClick={() => setDialog("upheld")}
      >
        Uphold decision
      </button>
      <button
        type="button"
        className={`btn ${styles.outlineBtn}`}
        onClick={() => setDialog("reversed")}
        disabled={!canReverse}
        aria-describedby={!canReverse ? `${id}-stale` : undefined}
      >
        Reverse decision
      </button>
      {!canReverse && (
        <p id={`${id}-stale`} className={styles.note}>
          A newer decision has replaced this one, so it can&rsquo;t be reversed. You can still
          uphold it, or act on the newer decision.
        </p>
      )}
      {error && !dialog && (
        <p role="alert" className={styles.dialogError}>
          {error}
        </p>
      )}

      <dialog
        ref={ref}
        className={styles.dialog}
        aria-labelledby={`${id}-t`}
        onClose={() => setDialog(null)}
      >
        <form className={styles.form} onSubmit={submit} noValidate>
          <h2 id={`${id}-t`} className={styles.dialogTitle}>
            {dialog === "reversed" ? "Reverse the decision?" : "Uphold the decision?"}
          </h2>
          <ul className={styles.effects}>
            {dialog === "reversed" ? (
              reverseEffects.map((e) => <li key={e}>{e}</li>)
            ) : (
              <li>Nothing changes. The founder is emailed that the decision stands.</li>
            )}
          </ul>
          <div>
            <label htmlFor={`${id}-reason`} className={styles.label}>
              Reason (sent to the founder)
            </label>
            <textarea
              id={`${id}-reason`}
              className={styles.textarea}
              value={reason}
              maxLength={1000}
              onChange={(e) => {
                setReason(e.target.value);
                setMissing(false);
              }}
              aria-invalid={missing || undefined}
              aria-describedby={missing ? `${id}-err` : undefined}
            />
            {missing && (
              <p id={`${id}-err`} className={styles.dialogError}>
                Add a reason.
              </p>
            )}
          </div>
          <div>
            <label htmlFor={`${id}-note`} className={styles.label}>
              Internal note (optional, never sent)
            </label>
            <textarea
              id={`${id}-note`}
              className={styles.textarea}
              value={note}
              maxLength={2000}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <div className={styles.preview} aria-label="Email to the founder">
            <p>
              <strong>Email to the founder:</strong> Update on your reconsideration request
            </p>
            <p>
              {dialog === "reversed"
                ? "We reviewed your request and reversed the decision."
                : "We reviewed your request and the decision stands."}
            </p>
            <p>Reason: {reason.trim() || "…"}</p>
          </div>
          {error && (
            <p role="alert" className={styles.dialogError}>
              {error}
            </p>
          )}
          <div className={styles.dialogActions}>
            <button type="button" className="btn btn-quiet" onClick={() => setDialog(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-dark" disabled={pending}>
              {pending
                ? "Working…"
                : dialog === "reversed"
                  ? "Reverse decision"
                  : "Uphold decision"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
