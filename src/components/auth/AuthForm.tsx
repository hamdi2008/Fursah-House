"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  logIn,
  requestPasswordReset,
  signUp,
  updatePassword,
  type AuthBanner,
  type AuthState,
} from "@/app/(auth)/actions";
import { Banner, FieldError, TextField } from "@/components/forms/Field";
import { emailError, passwordError } from "@/lib/validation";
import styles from "./AuthForm.module.css";

type Mode = "signup" | "login" | "forgot" | "reset";

const ACTIONS = {
  signup: signUp,
  login: logIn,
  forgot: requestPasswordReset,
  reset: updatePassword,
};
const SUBMIT = {
  signup: "Create account",
  login: "Log in",
  forgot: "Send reset link",
  reset: "Save new password",
};

const BANNERS: Record<AuthBanner, { text: string; link?: { label: string; href: string } }> = {
  exists: {
    text: "An account with this email already exists.",
    link: { label: "Log in instead", href: "/login" },
  },
  credentials: {
    text: "That email and password don’t match. Check them and try again.",
    link: { label: "Reset your password", href: "/forgot" },
  },
  rate: { text: "Too many attempts. Wait a few minutes, then try again." },
  network: { text: "We couldn’t reach Fursah House. Check your connection and try again." },
  expired: {
    text: "Your reset link has expired.",
    link: { label: "Send a new link", href: "/forgot" },
  },
};

export function AuthForm({
  mode,
  next,
  invite,
}: {
  mode: Mode;
  next?: string;
  /**
   * Sign-up: the code from an invitation link (if any), and whether a code is required (while
   * registration is invitation-only). A link's code is always sent, so switching registration
   * mid-sign-up doesn't lose it.
   */
  invite?: { code: string; required: boolean };
}) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(ACTIONS[mode], {});
  const [email, setEmail] = useState(state.email ?? "");
  const [code, setCode] = useState(invite?.code ?? "");
  const [adult, setAdult] = useState(false);
  const adultId = useId();
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Shown when required, or if registration became invitation-only while the form was open.
  const askInvite = !!invite?.required || !!state.fieldErrors?.invite;
  const needsEmail = mode !== "reset";
  const needsPassword = mode !== "forgot";
  const local = {
    email: needsEmail ? emailError(email) : undefined,
    password: !needsPassword
      ? undefined
      : mode === "login"
        ? password
          ? undefined
          : "Enter your password."
        : passwordError(password),
    password2:
      mode === "reset" && password2 !== password ? "The passwords don’t match." : undefined,
    invite: askInvite && !code.trim() ? "Enter your invitation code." : undefined,
    adult:
      mode === "signup" && !adult ? "Confirm you’re 18 or older to create an account." : undefined,
  };
  const server = state.fieldErrors ?? {};
  const show = (k: string) => submitted || !!touched[k];
  const errorFor = (k: keyof typeof local) => local[k] ?? server[k];

  // Move focus to the first invalid field after the server rejects a submission.
  useEffect(() => {
    if (state.fieldErrors)
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    setSubmitted(true);
    if (Object.values(local).some(Boolean)) {
      e.preventDefault();
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
    }
  }

  const banner = state.banner ? BANNERS[state.banner] : null;

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} noValidate className={styles.form}>
      {banner && (
        <Banner>
          {banner.text}{" "}
          {banner.link && (
            <Link href={banner.link.href}>
              {banner.link.label} <span aria-hidden="true">→</span>
            </Link>
          )}
        </Banner>
      )}
      {next && <input type="hidden" name="next" value={next} />}
      {needsEmail && (
        <TextField
          name="email"
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={mode === "signup" ? "name@example.com" : undefined}
          hint={mode === "forgot" ? "The email you signed up with." : undefined}
          value={email}
          onChange={setEmail}
          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
          error={errorFor("email")}
          showError={show("email")}
          required
        />
      )}
      {needsPassword && (
        <TextField
          name="password"
          label={mode === "reset" ? "New password" : "Password"}
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          hint={mode === "login" ? undefined : "At least 8 characters."}
          value={password}
          onChange={setPassword}
          onBlur={() => setTouched((t) => ({ ...t, password: true }))}
          error={errorFor("password")}
          showError={show("password")}
          required
        />
      )}
      {!askInvite && code && <input type="hidden" name="invite" value={code} />}
      {askInvite && (
        <TextField
          name="invite"
          label="Invitation code"
          autoComplete="off"
          hint="It’s in the invitation you were sent, for example ABCD-EFGH-JKMN."
          value={code}
          onChange={setCode}
          onBlur={() => setTouched((t) => ({ ...t, invite: true }))}
          error={errorFor("invite")}
          showError={show("invite") || !!server.invite}
          required
        />
      )}
      {mode === "reset" && (
        <TextField
          name="password2"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          value={password2}
          onChange={setPassword2}
          onBlur={() => setTouched((t) => ({ ...t, password2: true }))}
          error={errorFor("password2")}
          showError={show("password2")}
          required
        />
      )}
      {mode === "signup" && (
        <div className={styles.consent}>
          <div className={styles.checkRow}>
            <input
              id={adultId}
              type="checkbox"
              name="adult"
              checked={adult}
              onChange={(e) => setAdult(e.target.checked)}
              aria-invalid={show("adult") && !!errorFor("adult")}
              aria-describedby={show("adult") && errorFor("adult") ? `${adultId}-error` : undefined}
              required
            />
            <label htmlFor={adultId}>
              I&rsquo;m 18 or older, and I agree to the <Link href="/terms">Terms of Use</Link> and{" "}
              <Link href="/privacy">Privacy Policy</Link>.
            </label>
          </div>
          <FieldError
            id={`${adultId}-error`}
            message={show("adult") ? errorFor("adult") : undefined}
          />
        </div>
      )}
      {mode === "login" && (
        <Link href="/forgot" className={styles.forgot}>
          Forgot your password?
        </Link>
      )}
      <button type="submit" className={`btn btn-primary ${styles.submit}`} disabled={pending}>
        {pending ? "Please wait…" : SUBMIT[mode]} <span aria-hidden="true">→</span>
      </button>
      {mode === "signup" && (
        <p className={styles.small}>
          Only founders need an account. Visitors can browse and respond without one.
        </p>
      )}
      {mode === "forgot" && (
        <Link href="/login" className={styles.back}>
          <span aria-hidden="true">←</span> Back to log in
        </Link>
      )}
    </form>
  );
}
