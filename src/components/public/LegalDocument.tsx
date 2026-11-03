import type { ReactNode } from "react";
import styles from "./LegalDocument.module.css";

export type LegalSection = { id: string; title: string; body: ReactNode };

/**
 * Operator details that must be filled in before launch. Shown in [square brackets] and
 * highlighted so they can't be missed; the page also shows a notice while any remain.
 */
export function Placeholder({ children }: { children: ReactNode }) {
  return <span className={styles.placeholder}>[{children}]</span>;
}

/** Policy page layout: contents and numbered sections. */
export function LegalDocument({
  title,
  updated,
  intro,
  sections,
  pending = false,
}: {
  title: string;
  updated: string;
  intro: ReactNode;
  sections: LegalSection[];
  /** True while the text still contains a Placeholder. */
  pending?: boolean;
}) {
  return (
    <article className={styles.page}>
      {pending && (
        <p className={styles.draft} role="note">
          <strong>Before launch:</strong> the highlighted items in [square brackets] are still to be
          filled in.
        </p>
      )}
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.updated}>Last updated: {updated}</p>
      <div className={styles.intro}>{intro}</div>
      <nav aria-labelledby="contents-h" className={styles.contents}>
        <h2 id="contents-h" className={styles.contentsTitle}>
          Contents
        </h2>
        <ol>
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`}>{s.title}</a>
            </li>
          ))}
        </ol>
      </nav>
      {sections.map((s, i) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className={styles.section}>
          <h2 id={`${s.id}-h`} className={styles.h2}>
            {i + 1}. {s.title}
          </h2>
          {s.body}
        </section>
      ))}
    </article>
  );
}
