"use client";

import { useActionState, useState } from "react";
import {
  changeEmail,
  changePassword,
  requestDeletion,
  setPresenceHidden,
  type AccountState,
} from "@/app/dashboard/actions";
import { Banner, TextField } from "@/components/forms/Field";
import { ConfirmDialog, useAction } from "./Controls";
import styles from "./Dashboard.module.css";

function Result({ state }: { state: AccountState }) {
  if (!state.message) return null;
  return <Banner tone={state.ok ? "info" : "error"}>{state.message}</Banner>;
}

export function ChangeEmailForm({ current }: { current: string }) {
  const [state, action, pending] = useActionState<AccountState, FormData>(changeEmail, {});
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form action={action} className={styles.settingsForm} noValidate>
      <p className={styles.muted}>
        Currently <strong>{current}</strong>. Both addresses get a confirmation link. After the
        change, verify the new address to keep publishing.
      </p>
      <Result state={state} />
      <TextField
        name="email"
        label="New email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={setEmail}
        error={state.field?.email}
        showError
      />
      <TextField
        name="password"
        label="Current password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
        error={state.field?.password}
        showError
      />
      <button type="submit" className="btn btn-dark" disabled={pending}>
        {pending ? "Sending…" : "Change email"}
      </button>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<AccountState, FormData>(changePassword, {});
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  return (
    <form action={action} className={styles.settingsForm} noValidate>
      <Result state={state} />
      <TextField
        name="current"
        label="Current password"
        type="password"
        autoComplete="current-password"
        value={current}
        onChange={setCurrent}
        error={state.field?.current}
        showError
      />
      <TextField
        name="password"
        label="New password"
        hint="At least 8 characters."
        type="password"
        autoComplete="new-password"
        value={next}
        onChange={setNext}
        error={state.field?.password}
        showError
      />
      <button type="submit" className="btn btn-dark" disabled={pending}>
        {pending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}

export function PresenceToggle({ hidden }: { hidden: boolean }) {
  const { run, pending, error } = useAction();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className={styles.settingsForm}>
      {hidden ? (
        <p className={styles.muted}>
          <strong>Your pages are hidden.</strong> Your profile, projects and opportunities
          can&rsquo;t be opened by anyone, even with a direct link, and aren&rsquo;t in Explore.
          Nothing is deleted.
        </p>
      ) : (
        <>
          <p className={styles.muted}>
            Take everything off Fursah House for a while without deleting it. While hidden:
          </p>
          <ul className={styles.consequences}>
            <li>
              Your profile, projects and opportunities can&rsquo;t be opened by anyone, including
              people with a saved or shared link. They see &ldquo;page not found&rdquo;.
            </li>
            <li>They leave Explore, and nobody can respond to your opportunities.</li>
            <li>You can still sign in, edit and save drafts.</li>
            <li>Show them again at any time: they come back at the same links.</li>
          </ul>
        </>
      )}
      {hidden ? (
        <button
          type="button"
          className="btn btn-dark"
          disabled={pending}
          onClick={() => run(() => setPresenceHidden(false), "Your pages are public again.")}
        >
          Show my public pages
        </button>
      ) : (
        <button type="button" className="btn btn-quiet" onClick={() => setConfirm(true)}>
          Hide my public pages
        </button>
      )}
      <ConfirmDialog
        open={confirm}
        title="Hide your public pages?"
        body={
          <p>
            Your profile, projects and opportunities will stop being public straight away, even for
            people with a direct link, and nobody can respond to your opportunities. Nothing is
            deleted, and you can show them again here.
          </p>
        }
        confirmLabel="Hide my pages"
        busy={pending}
        error={error}
        onConfirm={() =>
          run(
            () => setPresenceHidden(true),
            "Your pages are hidden.",
            () => setConfirm(false),
          )
        }
        onClose={() => setConfirm(false)}
      />
    </div>
  );
}

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState<AccountState, FormData>(requestDeletion, {});
  const [password, setPassword] = useState("");
  return (
    <form action={action} className={styles.settingsForm} noValidate>
      {/* The period matches private.retention_policy.deletion_grace_days. */}
      <ul className={styles.consequences}>
        <li>Your public pages are taken down straight away.</li>
        <li>
          For 30 days you can still sign in and cancel the deletion from your dashboard. Everything
          comes back as it was.
        </li>
        <li>
          After 30 days your account, profile, projects, opportunities, drafts, images and Activity
          are permanently deleted. This can&rsquo;t be undone.
        </li>
        <li>
          If we&rsquo;ve made a moderation decision about your account, a minimal record of it is
          kept as our Privacy Policy explains.
        </li>
      </ul>
      <p className={styles.muted}>Enter your password to confirm it&rsquo;s you.</p>
      <Result state={state} />
      <TextField
        name="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
        error={state.field?.password}
        showError
      />
      <button type="submit" className={`btn ${styles.dangerBtn}`} disabled={pending}>
        {pending ? "Working…" : "Delete my account"}
      </button>
    </form>
  );
}
