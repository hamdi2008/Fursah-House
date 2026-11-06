import Link from "next/link";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/layout/AppHeader";
import styles from "./AuthShell.module.css";

type Props = {
  children: ReactNode;
  /** e.g. { text: "Already have an account?", label: "Log in", href: "/login" } */
  switchTo?: { text: string; label: string; href: string };
  /** Show the "how it works" panel beside the card on desktop. */
  explainer?: boolean;
  /** Shown at the right of the header instead of a switch link (e.g. the Admin pill). */
  badge?: ReactNode;
};

const STEPS = [
  { n: "01", title: "Introduce yourself", text: "Your name and a short bio" },
  {
    n: "02",
    title: "Share what you’re building",
    text: "A business or project, an opportunity, or both",
  },
  { n: "03", title: "Preview and publish", text: "Check it, verify your email, go live" },
];

export function AuthShell({ children, switchTo, explainer = false, badge }: Props) {
  return (
    <>
      <AppHeader>
        {badge}
        {switchTo && (
          <p className={styles.switch}>
            <span className={styles.switchText}>{switchTo.text}</span>{" "}
            <Link href={switchTo.href} className={styles.switchLink}>
              {switchTo.label}
            </Link>
          </p>
        )}
      </AppHeader>
      <main id="main" tabIndex={-1} className={styles.main}>
        <div className={`${styles.grid} ${explainer ? styles.withAside : ""}`}>
          <section className={styles.card}>{children}</section>
          {explainer && (
            <aside className={styles.aside} aria-labelledby="how-it-works">
              <p className={styles.eyebrow} id="how-it-works">
                How it works
              </p>
              <p className={styles.asideTitle}>From an idea to a public page in three steps.</p>
              <ol className={styles.steps}>
                {STEPS.map((s, i) => (
                  <li key={s.n} className={styles.step}>
                    <span className={`${styles.stepNum} ${styles[`num${i}`]}`} aria-hidden="true">
                      {s.n}
                    </span>
                    <span>
                      <span className={styles.stepTitle}>{s.title}</span>
                      <span className={styles.stepText}>{s.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <p className={styles.asideNote}>
                Your account is private. Your drafts save as you go, and nothing appears on Fursah
                House until you verify your email and choose to publish.
              </p>
            </aside>
          )}
        </div>
      </main>
    </>
  );
}

/** Heading + lead used at the top of every auth card. */
export function AuthHeading({ title, lead }: { title: string; lead?: ReactNode }) {
  return (
    <div className={styles.heading}>
      <h1 className={styles.title}>{title}</h1>
      {lead && <p className={styles.lead}>{lead}</p>}
    </div>
  );
}

/** Round status glyph for confirmation screens (✓ or !). */
export function StatusGlyph({ kind }: { kind: "ok" | "warn" | "mail" }) {
  const glyph = kind === "ok" ? "✓" : kind === "warn" ? "!" : "@";
  return (
    <span aria-hidden="true" className={`${styles.glyph} ${styles[kind]}`}>
      {glyph}
    </span>
  );
}
