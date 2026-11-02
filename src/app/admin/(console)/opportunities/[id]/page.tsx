import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "@/components/admin/Admin.module.css";
import { Badge, PageHead, Panel, VisBadge } from "@/components/admin/Bits";
import { DecisionsPanel, HoldNotice, ReportsPanel } from "@/components/admin/Detail";
import { OpportunityFields } from "@/components/admin/RevisionFields";
import { ContentActions } from "@/components/admin/ModerationActions";
import { STATUS_LABEL } from "@/lib/content";
import { getAdminData, getDecisions } from "@/lib/admin/data";

export const metadata: Metadata = { title: "Opportunity" };

export default async function AdminOpportunityPage({
  params,
}: PageProps<"/admin/opportunities/[id]">) {
  const { id } = await params;
  const data = await getAdminData();
  const item = data.opportunities.find((o) => o.id === id);
  if (!item) notFound();
  const founder = data.founders.find((f) => f.id === item.founderId)!;
  const decisions = await getDecisions("opportunity", id);
  return (
    <>
      <PageHead
        back={{ href: "/admin/opportunities", label: "Opportunities" }}
        eyebrow={`Opportunity · ${STATUS_LABEL[item.status]} (founder-set)`}
        title={item.name}
        badges={
          <>
            <VisBadge v={item.visibility} />
            {item.held === "changes" && <Badge tone="review">Changes in review</Badge>}
          </>
        }
      />
      <div className={styles.detail}>
        <div className={styles.stack}>
          <Panel title="Published content">
            {item.live ? (
              <OpportunityFields r={item.live} />
            ) : (
              <p className={styles.muted}>
                {item.publication === "never" && !item.held
                  ? "This is a private draft. Admins see its title only."
                  : "Nothing is live yet."}
              </p>
            )}
            {item.projectName && (
              <p className={styles.small} style={{ marginTop: 12 }}>
                Project: <Link href={`/admin/projects/${item.projectId}`}>{item.projectName}</Link>
              </p>
            )}
            {item.visibility.tone === "public" && item.slug && (
              <p style={{ marginTop: 16 }}>
                <Link
                  href={`/opportunities/${item.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View public page <span aria-hidden="true">↗</span>
                  <span className="visually-hidden"> (opens in a new tab)</span>
                </Link>
              </p>
            )}
          </Panel>
          {item.heldRevision && (
            <Panel
              title={item.held === "first" ? "Waiting for review" : "Changes waiting for review"}
            >
              <HoldNotice data={data} type="opportunity" id={id} />
              <div style={{ marginTop: 12 }}>
                <OpportunityFields r={item.heldRevision} />
              </div>
            </Panel>
          )}
          <Panel title="Founder">
            <p>
              <Link href={`/admin/founders/${founder.id}`} className={styles.rowLink}>
                {founder.name}
              </Link>{" "}
              <VisBadge v={founder.visibility} />
            </p>
          </Panel>
          <ReportsPanel data={data} type="opportunity" id={id} />
          <DecisionsPanel decisions={decisions} />
        </div>
        <Panel title="Moderation">
          <ContentActions item={item} founder={founder} />
        </Panel>
      </div>
    </>
  );
}
