import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "@/components/admin/Admin.module.css";
import { AppealActions } from "@/components/admin/AppealActions";
import {
  formatWhen,
  PageHead,
  Panel,
  REPORT_STATUS,
  ReportStatusBadge,
  SourceBadge,
  VisBadge,
} from "@/components/admin/Bits";
import { Field } from "@/components/admin/Detail";
import {
  decisionInEffect,
  getAdminData,
  getAppealEvents,
  getDecision,
  targetHref,
} from "@/lib/admin/data";

export const metadata: Metadata = { title: "Reconsideration request" };

const DECISION: Record<string, string> = {
  remove_content: "Removed from public view",
  restrict_account: "Account restricted",
};

export default async function AdminAppealPage({
  params,
}: PageProps<"/admin/reconsideration/[id]">) {
  const { id } = await params;
  const data = await getAdminData();
  const appeal = data.appeals.find((a) => a.id === id);
  if (!appeal) notFound();
  const [decision, events] = await Promise.all([
    getDecision(appeal.decision_id),
    getAppealEvents(id),
  ]);
  if (!decision) notFound();
  const founder = data.founders.find((f) => f.id === appeal.founder_id);
  const canReverse = await decisionInEffect(data, decision);
  const final = appeal.status === "upheld" || appeal.status === "reversed";
  const steps = [
    ["received", "Received"],
    ["under_review", "Under review"],
    [
      appeal.status === "reversed" ? "reversed" : "upheld",
      final ? REPORT_STATUS[appeal.status] : "Decision",
    ],
  ];
  const reverseEffects =
    decision.action === "restrict_account"
      ? [
          "The account is reinstated and published content becomes visible again, except items removed separately.",
          "The founder is emailed the outcome.",
        ]
      : [
          founder?.restricted
            ? "The content is restored, but stays hidden while the account is restricted."
            : "The content becomes visible again and returns to Explore if it’s open.",
          "Holds stay as they are. The founder is emailed the outcome.",
        ];

  return (
    <>
      <PageHead
        back={{ href: "/admin/reports?tab=reconsideration", label: "Reconsideration requests" }}
        eyebrow={`C-${appeal.number} · ${formatWhen(appeal.created_at)}`}
        title={`Request to reconsider: ${DECISION[decision.action]?.toLowerCase() ?? "decision"}`}
        badges={
          <>
            <ReportStatusBadge status={appeal.status} />
            <SourceBadge source="reconsideration" />
          </>
        }
      />
      <ol className={styles.chips} aria-label="Request progress" style={{ marginBottom: 20 }}>
        {steps.map(([key, label], i) => (
          <li key={key}>
            <span className={styles.chip} aria-current={appeal.status === key ? "step" : undefined}>
              {i + 1}. {label}
              {appeal.status === key && <span className="visually-hidden"> (current)</span>}
            </span>
          </li>
        ))}
      </ol>
      <div className={styles.detail}>
        <div className={styles.stack}>
          <Panel title="Original decision">
            <dl className={styles.kv}>
              <Field label="Decision">{DECISION[decision.action] ?? decision.action}</Field>
              <Field label="Made">{formatWhen(decision.created_at)}</Field>
              <Field label="Applies to">
                <Link href={targetHref(decision.target_type, decision.target_id)}>
                  {decision.target_label}
                </Link>
              </Field>
            </dl>
            <p style={{ marginTop: 14 }}>
              <strong>Reason sent to the founder:</strong> {decision.founder_reason}
            </p>
            {decision.internal_note && (
              <p className={styles.small}>Internal note: {decision.internal_note}</p>
            )}
            {!canReverse && !final && (
              <p className={styles.note}>
                A newer decision has replaced this one since the request was made.
              </p>
            )}
          </Panel>
          <Panel title="The founder’s explanation">
            <div className={styles.quote} style={{ marginTop: 0 }}>
              {appeal.explanation}
            </div>
            <p className={styles.small} style={{ marginTop: 10 }}>
              Sent{" "}
              {appeal.via === "link"
                ? "through the link in the decision email"
                : "from their dashboard"}
              .
            </p>
          </Panel>
          {founder && (
            <Panel title="Founder">
              <p>
                <Link href={`/admin/founders/${founder.id}`} className={styles.rowLink}>
                  {founder.name}
                </Link>{" "}
                <VisBadge v={founder.visibility} />
              </p>
            </Panel>
          )}
          {final && appeal.final_reason && (
            <Panel title="Outcome">
              <p>
                <strong>{REPORT_STATUS[appeal.status]}.</strong> Reason sent to the founder:{" "}
                {appeal.final_reason}
              </p>
            </Panel>
          )}
          <Panel title="History">
            <ul className={styles.history}>
              {events.map((e) => (
                <li key={e.id}>
                  <p>{e.note ?? REPORT_STATUS[e.kind]}</p>
                  <p className={styles.small}>{formatWhen(e.at)}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
        <Panel title="Decision">
          <AppealActions
            appealId={appeal.id}
            status={appeal.status}
            canReverse={canReverse}
            reverseEffects={reverseEffects}
          />
          <p className={styles.note}>
            Uphold and Reverse each email the founder the reason you give. Filing a request never
            changes anything by itself.
          </p>
        </Panel>
      </div>
    </>
  );
}
