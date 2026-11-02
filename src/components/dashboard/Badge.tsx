import styles from "./Dashboard.module.css";

export type BadgeKind =
  | "draft"
  | "published"
  | "unpublished"
  | "open"
  | "paused"
  | "closed"
  | "changes"
  | "review"
  | "removed";

const LABEL: Record<BadgeKind, string> = {
  draft: "Draft",
  published: "Published",
  unpublished: "Not public",
  open: "Open",
  paused: "Paused",
  closed: "Closed",
  changes: "Unpublished changes",
  review: "In review",
  removed: "Removed",
};

/** Status is never colour alone: every badge has a text label (and a glyph where approved). */
export function Badge({ kind }: { kind: BadgeKind }) {
  return (
    <span className={`${styles.badge} ${styles[`badge_${kind}`]}`}>
      {(kind === "open" || kind === "paused") && (
        <span aria-hidden="true" className={styles.badgeDot} />
      )}
      {LABEL[kind]}
    </span>
  );
}
