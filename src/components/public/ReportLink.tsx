"use client";

import { useRef, useState, useTransition } from "react";
import { submitReport, type ReportReason } from "@/app/(site)/actions";
import { Banner, ChoiceGroup, TextArea } from "@/components/forms/Field";
import styles from "./ReportLink.module.css";

const REASONS: { value: ReportReason; label: string }[] = [
  { value: "spam_misleading", label: "Spam or misleading information" },
  { value: "suspicious_fraud", label: "Suspicious or fraudulent activity" },
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "other", label: "Other" },
];

/**
 * "Something wrong with this …? Report it" and its dialog. No account needed. Escape and the
 * backdrop close it, and focus returns to the Report link.
 */
export function ReportLink({
  kind,
  id,
}: {
  kind: "founder" | "project" | "opportunity";
  id: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [reason, setReason] = useState<ReportReason | "">("");
  const [details, setDetails] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const noun = kind === "founder" ? "profile" : kind;

  function open() {
    setReason("");
    setDetails("");
    setDone(false);
    setError("");
    dialog.current?.showModal();
  }

  function send() {
    if (!reason) return;
    setError("");
    start(async () => {
      const res = await submitReport(kind, id, reason, details);
      if (res.ok) setDone(true);
      else setError(res.message);
    });
  }

  return (
    <div className={styles.line}>
      Something wrong with this {noun}?{" "}
      <button ref={opener} type="button" className={styles.link} onClick={open}>
        Report it
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={`report-title-${id}`}
        onClose={() => opener.current?.focus()}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        {done ? (
          <div className={styles.body}>
            <h2 id={`report-title-${id}`} className={styles.title}>
              Thanks for telling us
            </h2>
            <p className={styles.text}>Your report was sent to the Fursah House team for review.</p>
            <div className={styles.actions}>
              <button
                type="button"
                className="btn btn-dark"
                onClick={() => dialog.current?.close()}
                autoFocus
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form
            className={styles.body}
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <h2 id={`report-title-${id}`} className={styles.title}>
              Report this {noun}
            </h2>
            <p className={styles.text}>No account needed. Reports go to the Fursah House team.</p>
            <ChoiceGroup
              id={`report-reason-${id}`}
              label="Reason"
              value={reason}
              onChange={(v) => setReason(v as ReportReason)}
              columns={2}
              options={REASONS}
            />
            <TextArea
              id={`report-details-${id}`}
              label="Anything else?"
              marker="optional"
              value={details}
              onChange={setDetails}
              max={1000}
              rows={3}
            />
            {error && <Banner>{error}</Banner>}
            <div className={styles.actions}>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => dialog.current?.close()}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-dark" disabled={!reason || pending}>
                {pending ? "Sending…" : "Send report"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
