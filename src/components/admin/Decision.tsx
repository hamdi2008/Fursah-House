"use client";

import { useEffect, useId, useRef, useState } from "react";
import { decide, setReportStatus, type DecisionAction } from "@/app/admin/actions";
import { useAction } from "@/components/dashboard/Controls";
import styles from "./Admin.module.css";

type Variant = "dark" | "outline" | "danger" | "outlineDanger";

const VARIANT: Record<Variant, string> = {
  dark: "btn-dark",
  outline: styles.outlineBtn,
  danger: styles.dangerBtn,
  outlineDanger: styles.outlineDanger,
};

/** Native <dialog> shell: focus stays inside, Escape closes, focus returns to the opener. */
function useDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return ref;
}

export type EmailPreview = { subject: string; lines: string[] } | null;

/**
 * Button + decision dialog for remove / restore / restrict / reinstate / release. The reason is
 * required; the internal note is never sent. The email preview shows exactly what the founder
 * will receive, with the reason filled in as typed.
 */
export function DecisionButton(p: {
  action: DecisionAction;
  targetType: "founder" | "project" | "opportunity";
  targetId: string;
  trigger: string;
  variant: Variant;
  title: string;
  effects: string[];
  confirmLabel: string;
  danger?: boolean;
  reasonLabel: string;
  email: EmailPreview;
  reportId?: string | null;
  reportNumber?: number | null;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [resolve, setResolve] = useState(true);
  const [missing, setMissing] = useState(false);
  const { run, pending, error } = useAction();
  const ref = useDialog(open);
  const id = useId();
  const canResolve = !!p.reportId && p.action === "remove_content";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason.trim()) {
      setMissing(true);
      document.getElementById(`${id}-reason`)?.focus();
      return;
    }
    run(
      () =>
        decide({
          action: p.action,
          targetType: p.targetType,
          targetId: p.targetId,
          reason,
          note,
          reportId: p.reportId,
          resolveReport: canResolve && resolve,
        }),
      "Done. It’s recorded in Activity.",
      () => setOpen(false),
    );
  }

  return (
    <>
      <button type="button" className={`btn ${VARIANT[p.variant]}`} onClick={() => setOpen(true)}>
        {p.trigger}
      </button>
      <dialog
        ref={ref}
        className={styles.dialog}
        aria-labelledby={`${id}-title`}
        onClose={() => setOpen(false)}
      >
        <form className={styles.form} onSubmit={submit} noValidate>
          <h2 id={`${id}-title`} className={styles.dialogTitle}>
            {p.title}
          </h2>
          <ul className={styles.effects}>
            {p.effects.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          <div>
            <label htmlFor={`${id}-reason`} className={styles.label}>
              {p.reasonLabel}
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
              aria-describedby={missing ? `${id}-reason-err` : undefined}
              required
            />
            {missing && (
              <p id={`${id}-reason-err`} className={styles.dialogError}>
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
          {canResolve && (
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={resolve}
                onChange={(e) => setResolve(e.target.checked)}
              />
              Also mark report R-{p.reportNumber} as Resolved
            </label>
          )}
          {p.email && (
            <div className={styles.preview} aria-label="Email to the founder">
              <p>
                <strong>Email to the founder:</strong> {p.email.subject}
              </p>
              {p.email.lines.map((l) => (
                <p key={l}>{l.replace("{reason}", reason.trim() || "…")}</p>
              ))}
              <p className={styles.small}>
                No report text, reporter details or internal notes are included.
              </p>
            </div>
          )}
          {error && (
            <p role="alert" className={styles.dialogError}>
              {error}
            </p>
          )}
          <div className={styles.dialogActions}>
            <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              type="submit"
              className={`btn ${p.danger ? styles.dangerBtn : "btn-dark"}`}
              disabled={pending}
            >
              {pending ? "Working…" : p.confirmLabel}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** Report status controls. Mark In review and Reopen are immediate; Resolve and Dismiss ask why. */
export function ReportStatusActions({ reportId, status }: { reportId: string; status: string }) {
  const { run, pending, error } = useAction();
  const [dialog, setDialog] = useState<"resolved" | "dismissed" | null>(null);
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  const ref = useDialog(dialog !== null);
  const id = useId();
  const closed = status === "resolved" || status === "dismissed";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!dialog) return;
    if (!reason.trim()) {
      setMissing(true);
      return;
    }
    const to = dialog;
    run(
      () => setReportStatus(reportId, to, reason),
      to === "resolved" ? "Report resolved." : "Report dismissed.",
      () => {
        setDialog(null);
        setReason("");
      },
    );
  }

  return (
    <div className={styles.actions}>
      {status === "new" && (
        <button
          type="button"
          className="btn btn-dark"
          disabled={pending}
          onClick={() => run(() => setReportStatus(reportId, "in_review"), "Marked In review.")}
        >
          Mark In review
        </button>
      )}
      {!closed && (
        <>
          <button
            type="button"
            className={`btn ${styles.outlineBtn}`}
            onClick={() => setDialog("resolved")}
          >
            Resolve, no content change
          </button>
          <button
            type="button"
            className={`btn ${styles.outlineBtn}`}
            onClick={() => setDialog("dismissed")}
          >
            Dismiss report
          </button>
        </>
      )}
      {closed && (
        <button
          type="button"
          className={`btn ${styles.outlineBtn}`}
          disabled={pending}
          onClick={() => run(() => setReportStatus(reportId, "in_review"), "Report reopened.")}
        >
          Reopen report
        </button>
      )}
      {error && !dialog && (
        <p role="alert" className={styles.dialogError}>
          {error}
        </p>
      )}
      <p className={styles.note}>Changing the report status never changes the content.</p>

      <dialog
        ref={ref}
        className={styles.dialog}
        aria-labelledby={`${id}-t`}
        onClose={() => setDialog(null)}
      >
        <form className={styles.form} onSubmit={submit} noValidate>
          <h2 id={`${id}-t`} className={styles.dialogTitle}>
            {dialog === "dismissed" ? "Dismiss this report?" : "Resolve this report?"}
          </h2>
          <ul className={styles.effects}>
            <li>
              {dialog === "dismissed"
                ? "Use this when the report doesn’t hold up. The content stays as it is."
                : "Use this when the issue is handled. Resolving doesn’t remove content."}
            </li>
            <li>The reporter isn’t notified.</li>
          </ul>
          <div>
            <label htmlFor={`${id}-r`} className={styles.label}>
              Reason (internal, not sent)
            </label>
            <textarea
              id={`${id}-r`}
              className={styles.textarea}
              value={reason}
              maxLength={1000}
              onChange={(e) => {
                setReason(e.target.value);
                setMissing(false);
              }}
              aria-invalid={missing || undefined}
              aria-describedby={missing ? `${id}-r-err` : undefined}
            />
            {missing && (
              <p id={`${id}-r-err`} className={styles.dialogError}>
                Add a reason.
              </p>
            )}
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
              {pending ? "Working…" : dialog === "dismissed" ? "Dismiss report" : "Resolve report"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
