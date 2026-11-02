import type { ReactNode } from "react";
import Link from "next/link";
import {
  CATEGORY_STYLE,
  COMPENSATION,
  STAGE,
  STATUS_LABEL,
  TONES,
  initials,
  type Category,
  type Compensation,
  type OpportunityStatus,
  type Stage,
} from "@/lib/content";
import styles from "./Bits.module.css";

/** A link on a public page, or plain text inside an onboarding preview. */
export function MaybeLink({
  href,
  preview,
  className,
  children,
  ...rest
}: {
  href: string;
  preview?: boolean;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}) {
  if (preview) return <span className={className}>{children}</span>;
  return (
    <Link href={href} className={className} {...rest}>
      {children}
    </Link>
  );
}

export function CategoryTag({ category }: { category: Category }) {
  const s = CATEGORY_STYLE[category] ?? CATEGORY_STYLE.Other;
  return (
    <span className={styles.tag} style={{ background: s.bg, color: s.fg }}>
      {category}
    </span>
  );
}

export function StatusPill({ status }: { status: OpportunityStatus }) {
  return (
    <span className={`${styles.status} ${styles[status]}`}>
      <span aria-hidden="true" className={styles.statusDot} />
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Stage shapes are part of the meaning, so the label is always shown with them. */
export function StageShape({ stage, size = "small" }: { stage: Stage; size?: "small" | "large" }) {
  return (
    <span
      aria-hidden="true"
      className={`${styles.shape} ${styles[`shape${stage}`]} ${size === "large" ? styles.shapeLarge : ""}`}
      style={{ color: STAGE[stage].color }}
    />
  );
}

export function StagePill({ stage }: { stage: Stage }) {
  return (
    <span className={styles.stagePill} style={{ background: STAGE[stage].soft }}>
      <StageShape stage={stage} />
      {stage}
    </span>
  );
}

export function CompensationPill({ compensation }: { compensation: Compensation }) {
  return (
    <span className={styles.payPill} style={{ background: COMPENSATION[compensation].swatch }}>
      {compensation}
    </span>
  );
}

export function Avatar({
  name,
  tone,
  imageUrl,
  size = 56,
}: {
  name: string;
  tone: number;
  imageUrl?: string | null;
  size?: number;
}) {
  const [bg, fg] = TONES[tone % TONES.length];
  return (
    <span
      aria-hidden="true"
      className={styles.avatar}
      style={{
        background: bg,
        color: fg,
        width: size,
        height: size,
        fontSize: Math.round(size * 0.36),
      }}
    >
      {imageUrl ? (
        // Published media from our own storage, already resized server-side.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className={styles.image} />
      ) : (
        initials(name) || "?"
      )}
    </span>
  );
}

export function Monogram({
  name,
  tone,
  imageUrl,
  size = 48,
}: {
  name: string;
  tone: number;
  imageUrl?: string | null;
  size?: number;
}) {
  const [bg, fg] = TONES[tone % TONES.length];
  return (
    <span
      aria-hidden="true"
      className={styles.monogram}
      style={{
        background: bg,
        color: fg,
        width: size,
        height: size,
        fontSize: Math.round(size * 0.34),
      }}
    >
      {imageUrl ? (
        // Published media from our own storage, already resized server-side.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className={styles.image} />
      ) : (
        initials(name) || "?"
      )}
    </span>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className={styles.eyebrow}>{children}</p>;
}

/** Location pin and clock glyphs used in meta rows. */
export function MetaIcon({ kind }: { kind: "pin" | "clock" }) {
  return kind === "pin" ? (
    <svg aria-hidden="true" viewBox="0 0 16 16" className={styles.metaIcon}>
      <path
        d="M8 14.5s4.5-4.2 4.5-8a4.5 4.5 0 0 0-9 0c0 3.8 4.5 8 4.5 8Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="8" cy="6.5" r="1.6" fill="currentColor" />
    </svg>
  ) : (
    <svg aria-hidden="true" viewBox="0 0 16 16" className={styles.metaIcon}>
      <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M8 4.8V8l2.2 1.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
