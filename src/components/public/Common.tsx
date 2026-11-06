import Link from "next/link";
import { MaybeLink } from "./Bits";
import styles from "./Detail.module.css";

type Crumb = { label: string; href?: string; color: string };

export function Breadcrumbs({
  back,
  items,
  preview,
}: {
  back: { label: string; href: string };
  items: Crumb[];
  preview?: boolean;
}) {
  return (
    <nav aria-label="Breadcrumb" className={styles.crumbs}>
      <ol>
        <li>
          <MaybeLink href={back.href} preview={preview} className={styles.crumbLink}>
            <span aria-hidden="true">←</span> {back.label}
          </MaybeLink>
        </li>
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${c.label}-${i}`}>
              <span aria-hidden="true" className={styles.crumbSep}>
                /
              </span>
              <span
                aria-hidden="true"
                className={styles.crumbKey}
                style={{ background: c.color }}
              />
              {last || !c.href ? (
                <span aria-current={last ? "page" : undefined} className={styles.crumbCurrent}>
                  {c.label}
                </span>
              ) : (
                <MaybeLink href={c.href} preview={preview} className={styles.crumbLink}>
                  {c.label}
                </MaybeLink>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const EXPLORE = [
  { href: "/?tab=opportunities#explore", label: "Browse opportunities", color: "var(--coral)" },
  { href: "/?tab=founders#explore", label: "Meet more founders", color: "var(--yellow)" },
  { href: "/?tab=projects#explore", label: "See businesses and projects", color: "var(--cobalt)" },
];

export function KeepExploring() {
  return (
    <nav aria-labelledby="keep-exploring" className={styles.keepExploring}>
      <p id="keep-exploring" className={styles.keepTitle}>
        Keep exploring Fursah House
      </p>
      <ul>
        {EXPLORE.map((x) => (
          <li key={x.href}>
            <Link href={x.href} className={styles.keepLink}>
              <span
                aria-hidden="true"
                className={styles.crumbKey}
                style={{ background: x.color }}
              />
              {x.label} <span aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
