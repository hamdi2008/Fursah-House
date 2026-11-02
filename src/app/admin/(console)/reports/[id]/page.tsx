import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "@/components/admin/Admin.module.css";
import {
  Badge,
  formatWhen,
  PageHead,
  Panel,
  REASON_LABEL,
  REPORT_STATUS,
  ReportStatusBadge,
  SourceBadge,
  VisBadge,
} from "@/components/admin/Bits";
import { ReportStatusActions } from "@/components/admin/Decision";
import { Field } from "@/components/admin/Detail";
import { AccountActions, ContentActions } from "@/components/admin/ModerationActions";
import { OpportunityFields, ProjectFields } from "@/components/admin/RevisionFields";
import { getAdminData, getReportEvents } from "@/lib/admin/data";

export const metadata: Metadata = { title: "Report" };

const KIND = { founder: "Profile", project: "Project", opportunity: "Opportunity" } as const;

function eventText(e: {
  kind: string;
  from_status: string | null;
  to_status: string | null;
  note: string | null;
}) {
  if (e.kind === "created") return "Report received from a visitor";
  if (e.kind === "merged") return "A similar report was merged into this one";
  if (e.kind === "status")
    return `Status changed from ${REPORT_STATUS[e.from_status ?? ""] ?? e.from_status} to ${
      REPORT_STATUS[e.to_status ?? ""] ?? e.to_status
    }`;
  return "Marked important";
}

export default async function AdminReportPage({ params }: PageProps<"/admin/reports/[id]">) {
  const { id } = await params;
  const data = await getAdminData();
  const report = data.reports.find((r) => r.id === id);
  if (!report) notFound();
  const events = await getReportEvents(id);
  const founder = data.founders.find((f) => f.id === report.founder_id);
  const item =
    report.target_type === "project"
      ? data.projects.find((p) => p.id === report.target_id)
      : report.target_type === "opportunity"
        ? data.opportunities.find((o) => o.id === report.target_id)
        : undefined;
  const others = data.reports.filter(
    (r) => r.id !== id && r.target_type === report.target_type && r.target_id === report.target_id,
  );
  const target = { id: report.id, number: report.number };
  const steps = ["new", "in_review", report.status === "dismissed" ? "dismissed" : "resolved"];

  return (
    <>
      <PageHead
        back={{ href: "/admin/reports", label: "Reports & Moderation" }}
        eyebrow={`R-${report.number} · ${formatWhen(report.created_at)}`}
        title={REASON_LABEL[report.reason] ?? report.reason}
        badges={
          <>
            <ReportStatusBadge status={report.status} />
            <SourceBadge source={report.source as "visitor" | "auto"} />
            {report.important && <Badge tone="hidden">Important</Badge>}
          </>
        }
      />
      <ol className={styles.chips} aria-label="Report progress" style={{ marginBottom: 20 }}>
        {steps.map((s, i) => (
          <li key={s}>
            <span className={styles.chip} aria-current={report.status === s ? "step" : undefined}>
              {i + 1}. {REPORT_STATUS[s]}
              {report.status === s && <span className="visually-hidden"> (current)</span>}
            </span>
          </li>
        ))}
      </ol>
      <div className={styles.detail}>
        <div className={styles.stack}>
          <Panel title="The report">
            <dl className={styles.kv}>
              <Field label="Source">
                {report.source === "visitor"
                  ? "Visitor (no contact details kept)"
                  : "Automated check"}
              </Field>
              <Field label="Content type">{KIND[report.target_type as keyof typeof KIND]}</Field>
              <Field label="Submitted">{formatWhen(report.created_at)}</Field>
            </dl>
            {report.details && (
              <div className={styles.quote}>
                <p className={styles.contentLabel}>Reporter’s explanation</p>
                {report.details}
              </div>
            )}
            {report.merged_count > 0 && (
              <p className={styles.note} style={{ marginTop: 12 }}>
                {report.merged_count} similar{" "}
                {report.merged_count === 1 ? "report was" : "reports were"} merged into this one to
                avoid duplicates.
              </p>
            )}
          </Panel>

          <Panel
            title="Reported content"
            aside={
              item ? (
                <VisBadge v={item.visibility} />
              ) : (
                founder && <VisBadge v={founder.visibility} />
              )
            }
          >
            {item?.kind === "project" && item.live && <ProjectFields r={item.live} />}
            {item?.kind === "opportunity" && item.live && <OpportunityFields r={item.live} />}
            {item && !item.live && (
              <p className={styles.muted}>Nothing is live for this item now.</p>
            )}
            {!item && founder && (
              <p>
                The founder&rsquo;s profile:{" "}
                <Link href={`/admin/founders/${founder.id}`}>{founder.name}</Link>
              </p>
            )}
            {!item && !founder && <p className={styles.muted}>This content no longer exists.</p>}
            {item && (
              <p style={{ marginTop: 12 }}>
                <Link
                  href={`/admin/${item.kind === "project" ? "projects" : "opportunities"}/${item.id}`}
                >
                  Open admin view <span aria-hidden="true">→</span>
                </Link>
              </p>
            )}
          </Panel>

          {founder && (
            <Panel title="Founder">
              <p>
                <Link href={`/admin/founders/${founder.id}`} className={styles.rowLink}>
                  {founder.name}
                </Link>{" "}
                <VisBadge v={founder.visibility} />
              </p>
              <p className={styles.small}>
                Since {formatWhen(founder.createdAt)} · {founder.openReports} open reports in total
              </p>
            </Panel>
          )}

          <Panel title="Other reports on this content">
            {others.length === 0 ? (
              <p className={styles.muted}>None.</p>
            ) : (
              <ul className={styles.feed}>
                {others.map((r) => (
                  <li key={r.id}>
                    <p className={styles.feedTitle}>
                      <Link href={`/admin/reports/${r.id}`}>
                        R-{r.number} · {REASON_LABEL[r.reason]}
                      </Link>
                    </p>
                    <p className={styles.feedMeta}>
                      {REPORT_STATUS[r.status]} · {formatWhen(r.created_at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="History">
            <ul className={styles.history}>
              {events.map((e) => (
                <li key={e.id}>
                  <p>{eventText(e)}</p>
                  {e.note && e.kind === "status" && (
                    <p className={styles.small}>Reason: {e.note}</p>
                  )}
                  <p className={styles.small}>{formatWhen(e.at)}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className={styles.stack}>
          <Panel title="Report status">
            <ReportStatusActions reportId={report.id} status={report.status} />
          </Panel>
          {founder && (
            <Panel title="Content and account">
              {item && <ContentActions item={item} founder={founder} report={target} />}
              <div style={{ marginTop: item ? 10 : 0 }}>
                <AccountActions
                  founder={founder}
                  removedItems={
                    [...data.projects, ...data.opportunities].filter(
                      (i) => i.founderId === founder.id && i.removed,
                    ).length
                  }
                  report={target}
                />
              </div>
              <p className={styles.note}>
                Removal and restriction email the founder. Restrict only when the account itself is
                the problem.
              </p>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
