import Link from "next/link";
import type { ReactNode } from "react";
import type { AdminData, DecisionRow } from "@/lib/admin/data";
import styles from "./Admin.module.css";
import {
  formatWhen,
  HOLD_LABEL,
  Panel,
  REASON_LABEL,
  ReportStatusBadge,
  SourceBadge,
} from "./Bits";

// Shared sections of the admin detail pages. Links and emails from founder content are shown as
// text, never as live links, so a flagged URL can't be opened by accident.

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children || <span className={styles.muted}>—</span>}</dd>
    </div>
  );
}

export function TextUrl({ value }: { value: string }) {
  return value ? <code className={styles.code}>{value}</code> : null;
}

export function HoldNotice({ data, type, id }: { data: AdminData; type: string; id: string }) {
  const hold = data.holds.find((h) => h.target_type === type && h.target_id === id);
  if (!hold) return null;
  return (
    <p className={styles.note}>
      <strong>Held for review</strong> since {formatWhen(hold.created_at)} ·{" "}
      {HOLD_LABEL[hold.reason_code] ?? hold.reason_code}. The founder sees only that it&rsquo;s in
      review.
    </p>
  );
}

export function ReportsPanel({ data, type, id }: { data: AdminData; type: string; id: string }) {
  const reports = data.reports.filter((r) => r.target_type === type && r.target_id === id);
  return (
    <Panel title="Reports" id="p-reports">
      {reports.length === 0 ? (
        <p className={styles.muted}>No reports.</p>
      ) : (
        <ul className={styles.feed}>
          {reports.map((r) => (
            <li key={r.id}>
              <p className={styles.feedTitle}>
                <Link href={`/admin/reports/${r.id}`}>
                  R-{r.number} · {REASON_LABEL[r.reason]}
                </Link>
              </p>
              <div className={styles.badges} style={{ marginTop: 6 }}>
                <SourceBadge source={r.source as "visitor" | "auto"} />
                <ReportStatusBadge status={r.status} />
              </div>
              <p className={styles.feedMeta}>{formatWhen(r.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const DECISION_LABEL: Record<string, string> = {
  remove_content: "Removed",
  restore_content: "Restored",
  restrict_account: "Account restricted",
  reinstate_account: "Account reinstated",
  release_hold: "Released from review",
  uphold_appeal: "Reconsideration: decision upheld",
};

export function DecisionsPanel({ decisions }: { decisions: DecisionRow[] }) {
  return (
    <Panel title="Moderation history" id="p-decisions">
      {decisions.length === 0 ? (
        <p className={styles.muted}>No decisions yet.</p>
      ) : (
        <ul className={styles.history}>
          {decisions.map((d) => (
            <li key={d.id}>
              <p>
                <strong>
                  {DECISION_LABEL[d.action] ?? d.action}
                  {d.reverses_decision_id && " (reconsideration reversed the decision)"}
                </strong>{" "}
                · {formatWhen(d.created_at)}
              </p>
              <p className={styles.small}>Reason: {d.founder_reason}</p>
              {d.internal_note && <p className={styles.small}>Internal note: {d.internal_note}</p>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
