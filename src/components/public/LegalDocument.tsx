import type { ReactNode } from "react";
import styles from "./LegalDocument.module.css";

export type LegalSection = { id: string; title: string; body: ReactNode };

/**
 * Policy page layout: draft notice, contents and numbered sections. Text in [square brackets]
 * is waiting for a decision or legal review and must be resolved before launch.
 */
export function LegalDocument({
  title,
  updated,
  intro,
  sections,
}: {
  title: string;
  updated: string;
  intro: ReactNode;
  sections: LegalSection[];
}) {
  return (
    <article className={styles.page}>
      <p className={styles.draft} role="note">
        <strong>Draft for review.</strong> This text hasn&rsquo;t been reviewed by a lawyer yet and
        isn&rsquo;t in force. Items in [square brackets] are still to be confirmed.
      </p>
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
