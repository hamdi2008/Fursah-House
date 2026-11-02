"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import type { AppealKind, AppealResult } from "@/app/(auth)/reconsider/actions";
import { AuthHeading, StatusGlyph } from "@/components/auth/AuthShell";
import { Banner } from "@/components/forms/Field";
import { appealState, decisionSummary, type AppealView } from "@/lib/appeals/view";
import styles from "./Reconsider.module.css";

type Submit = (explanation: string, kind: AppealKind) => Promise<AppealResult>;

/**
 * The founder's reconsideration page (approved states: invalid link, nothing to reconsider,
 * request pending, form, request received). After an upheld decision it offers one more request
 * with substantial new information (D4). Used from the emailed link and from the dashboard.
 */
export function Reconsider({
  view,
  submit,
  signedIn,
}: {
  view: AppealView | null;
  submit: Submit;
  signedIn: boolean;
}) {
  const [done, setDone] = useState<number | null>(null);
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
  if (state === "decided") {
    const a = view.appeal!;
    return (
      <>
        <StatusGlyph kind={a.status === "reversed" ? "ok" : "warn"} />
        <AuthHeading
          title="We’ve reviewed your request"
          lead={
            a.status === "reversed"
              ? `We reversed the decision on request C-${a.number}.`
              : `The decision stands on request C-${a.number}. We emailed you the details.`
          }
        />
        {a.final_reason && (
          <p className={styles.reason}>
            <strong>Reason:</strong> {a.final_reason}
          </p>
        )}
        {view.can_add_information ? (
          <AppealForm
            heading="Have substantial new information?"
            label="What’s new since we decided?"
            hint="Tell us what has changed or what we didn’t know. You can send this once."
            note="Your content stays as it is until we decide."
            onSubmit={(text) => submit(text, "new_information")}
            onDone={setDone}
          />
        ) : (
          dashboard
        )}
      </>
    );
  }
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

  return (
    <>
      <AuthHeading title="Request reconsideration" />
      <div className={styles.decision}>
        <p className={styles.what}>{decisionSummary(view)}</p>
        <p>
          <strong>Reason:</strong> {view.reason}
        </p>
      </div>
      <AppealForm
        label="Why should we take another look?"
        hint="Explain what you think we got wrong, or what you’ve changed."
        note="Your content stays as it is until we decide. One request per decision."
        onSubmit={(text) => submit(text, "standard")}
        onDone={setDone}
      />
    </>
  );
}

function AppealForm({
  heading,
  label,
  hint,
  note,
  onSubmit,
  onDone,
}: {
  heading?: string;
  label: string;
  hint: string;
  note: string;
  onSubmit: (text: string) => Promise<AppealResult>;
  onDone: (number: number) => void;
}) {
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const invalid = touched && !text.trim();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!text.trim()) {
      ref.current?.focus();
      return;
    }
    setError(null);
    start(async () => {
      const r = await onSubmit(text.trim());
      if (r.ok) onDone(r.number);
      else setError(r.message);
    });
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className={styles.form}
      aria-labelledby={heading ? `${id}-h` : undefined}
    >
      {heading && (
        <h2 id={`${id}-h`} className={styles.subhead}>
          {heading}
        </h2>
      )}
      {error && <Banner>{error}</Banner>}
      <div>
        <label htmlFor={`${id}-text`} className={styles.label}>
          {label}
        </label>
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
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
      <p className={styles.hint}>{note}</p>
    </form>
  );
}
