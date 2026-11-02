"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import type { AppealResult } from "@/app/(auth)/reconsider/actions";
import { AuthHeading, StatusGlyph } from "@/components/auth/AuthShell";
import { Banner } from "@/components/forms/Field";
import { appealState, decisionSummary, type AppealView } from "@/lib/appeals/view";
import styles from "./Reconsider.module.css";

/**
 * The founder's reconsideration page (approved states: invalid link, nothing to reconsider,
 * request pending, form, request received). Used from the emailed link and from the dashboard.
 */
export function Reconsider({
  view,
  submit,
  signedIn,
}: {
  view: AppealView | null;
  submit: (explanation: string) => Promise<AppealResult>;
  signedIn: boolean;
}) {
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const state = appealState(view);
  const dashboard = signedIn ? (
    <Link href="/dashboard" className="btn btn-dark">
      Go to your dashboard
    </Link>
  ) : (
    <Link href="/login?next=/dashboard" className="btn btn-dark">
      Log in to your dashboard
    </Link>
  );

  if (done !== null)
    return (
      <>
        <StatusGlyph kind="ok" />
        <AuthHeading
          title="Request received"
          lead={`Thanks. We’ll review request C-${done} and email you the decision. Nothing changes until then.`}
        />
        {dashboard}
      </>
    );
  if (state === "invalid" || !view || !view.found)
    return (
      <>
        <StatusGlyph kind="warn" />
        <AuthHeading
          title="This link isn’t valid"
          lead="It may have expired. Sign in to your dashboard to see your account status."
        />
        {dashboard}
      </>
    );
  if (state === "pending")
    return (
      <>
        <StatusGlyph kind="mail" />
        <AuthHeading
          title="Your request is with us"
          lead={`Request C-${view.appeal!.number} is being reviewed. We’ll email you when there’s a decision.`}
        />
        {dashboard}
      </>
    );
  if (state === "decided")
    return (
      <>
        <StatusGlyph kind={view.appeal!.status === "reversed" ? "ok" : "warn"} />
        <AuthHeading
          title="We’ve reviewed your request"
          lead={
            view.appeal!.status === "reversed"
              ? `We reversed the decision on request C-${view.appeal!.number}.`
              : `The decision stands on request C-${view.appeal!.number}. We emailed you the details.`
          }
        />
        {view.appeal!.final_reason && (
          <p className={styles.reason}>
            <strong>Reason:</strong> {view.appeal!.final_reason}
          </p>
        )}
        {dashboard}
      </>
    );
  if (state === "nothing")
    return (
      <>
        <StatusGlyph kind="ok" />
        <AuthHeading
          title="Nothing to reconsider"
          lead="There’s no active removal or restriction on this item, so there’s nothing to reconsider."
        />
        {dashboard}
      </>
    );

  const invalid = touched && !text.trim();
  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!text.trim()) {
      ref.current?.focus();
      return;
    }
    setError(null);
    start(async () => {
      const r = await submit(text.trim());
      if (r.ok) setDone(r.number);
      else setError(r.message);
    });
  }

  return (
    <>
      <AuthHeading title="Request reconsideration" />
      <div className={styles.decision}>
        <p className={styles.what}>{decisionSummary(view)}</p>
        <p>
          <strong>Reason:</strong> {view.reason}
        </p>
      </div>
      <form onSubmit={onSubmit} noValidate className={styles.form}>
        {error && <Banner>{error}</Banner>}
        <div>
          <label htmlFor={`${id}-text`} className={styles.label}>
            Why should we take another look?
          </label>
          <p id={`${id}-hint`} className={styles.hint}>
            Explain what you think we got wrong, or what you’ve changed.
          </p>
          <textarea
            ref={ref}
            id={`${id}-text`}
            className={styles.textarea}
            value={text}
            maxLength={1000}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-required="true"
            aria-invalid={invalid || undefined}
            aria-describedby={`${id}-hint${invalid ? ` ${id}-err` : ""}`}
          />
          {invalid && (
            <p id={`${id}-err`} className={styles.error}>
              <span aria-hidden="true">! </span>Add a short explanation.
            </p>
          )}
        </div>
        <button type="submit" className={`btn btn-dark ${styles.submit}`} disabled={pending}>
          {pending ? "Sending…" : "Send request"}
        </button>
        <p className={styles.hint}>
          Your content stays as it is until we decide. One request per decision.
        </p>
      </form>
    </>
  );
}
