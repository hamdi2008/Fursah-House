import type { AdminFounder, AdminOpportunity, AdminProject } from "@/lib/admin/data";
import { plural } from "@/lib/content";
import styles from "./Admin.module.css";
import { DecisionButton } from "./Decision";

// Decision buttons with the approved dialog copy. Email previews mirror src/lib/email/templates.ts.

type Report = { id: string; number: number } | null;

export function ContentActions({
  item,
  founder,
  report = null,
}: {
  item: AdminProject | AdminOpportunity;
  founder: AdminFounder;
  report?: Report;
}) {
  const kind = item.kind;
  const common = {
    targetType: kind,
    targetId: item.id,
    reportId: report?.id,
    reportNumber: report?.number,
  };
  const canRemove =
    !item.removed && item.publication !== "never" && (item.live || item.held === "first");
  return (
    <div className={styles.actions}>
      {item.held && (
        <DecisionButton
          {...common}
          action="release_hold"
          trigger={item.held === "first" ? "Release and publish" : "Release held changes"}
          variant="dark"
          title={`Release this ${kind}?`}
          effects={[
            item.held === "first"
              ? "It publishes immediately and appears in Explore."
              : "Its latest changes replace the live version immediately.",
            "The founder is emailed that it’s live.",
          ]}
          confirmLabel="Release and publish"
          reasonLabel="Reason (recorded in activity)"
          email={{
            subject: `Your ${kind} on Fursah House is live`,
            lines: [`We reviewed “${item.name}” and it’s now live.`],
          }}
        />
      )}
      {canRemove && (
        <DecisionButton
          {...common}
          action="remove_content"
          trigger="Remove content"
          variant="danger"
          title={`Remove “${item.name}”?`}
          effects={[
            "It disappears from Explore and its page stops working as a listing.",
            ...(item.kind === "project" && item.linkedOpportunities > 0
              ? [
                  `${plural(item.linkedOpportunities, "linked opportunity stays", "linked opportunities stay")} public on ${founder.name}’s profile, without a link to this project.`,
                ]
              : []),
            "Nothing is deleted. You can restore it later.",
          ]}
          confirmLabel="Remove from public"
          danger
          reasonLabel="Reason (sent to the founder)"
          email={{
            subject: `Your ${kind} on Fursah House was removed`,
            lines: [
              `We removed “${item.name}” from public view.`,
              "Reason: {reason}",
              "If you think this was a mistake, you can ask us to reconsider. (Button: Request reconsideration)",
            ],
          }}
        />
      )}
      {item.removed && (
        <DecisionButton
          {...common}
          action="restore_content"
          trigger="Restore content"
          variant="outline"
          title={`Restore “${item.name}”?`}
          effects={[
            founder.restricted
              ? "The founder’s account is still restricted, so it stays hidden until they’re reinstated."
              : founder.profileRemoved
                ? "The founder’s profile is removed, so it stays hidden until the profile is restored."
                : "It becomes visible again and returns to Explore if it’s open.",
            ...(item.held
              ? ["Its held changes stay held. Releasing them is a separate decision."]
              : []),
          ]}
          confirmLabel="Restore"
          reasonLabel="Reason (recorded in activity)"
          email={null}
        />
      )}
      {!canRemove && !item.removed && !item.held && (
        <p className={styles.note}>
          {item.publication === "never"
            ? "This is a private draft. There’s nothing public to moderate."
            : "The founder unpublished this. There’s nothing public to moderate."}
        </p>
      )}
    </div>
  );
}

export function AccountActions({
  founder,
  removedItems,
  report = null,
}: {
  founder: AdminFounder;
  removedItems: number;
  report?: Report;
}) {
  const common = {
    targetType: "founder" as const,
    targetId: founder.id,
    reportId: report?.id,
    reportNumber: report?.number,
  };
  return (
    <div className={styles.actions}>
      {founder.held && (
        <DecisionButton
          {...common}
          action="release_hold"
          trigger={founder.held === "first" ? "Release profile" : "Release profile changes"}
          variant="dark"
          title="Release this profile?"
          effects={[
            founder.held === "first"
              ? "It publishes immediately, with any items that were waiting for it."
              : "The latest profile changes replace the live version immediately.",
            "The founder is emailed that it’s live.",
          ]}
          confirmLabel="Release and publish"
          reasonLabel="Reason (recorded in activity)"
          email={{
            subject: "Your profile on Fursah House is live",
            lines: [`We reviewed “${founder.name}” and it’s now live.`],
          }}
        />
      )}
      {founder.profile && !founder.profileRemoved && (
        <DecisionButton
          {...common}
          action="remove_content"
          trigger="Remove profile"
          variant="danger"
          title={`Remove ${founder.name}’s profile?`}
          effects={[
            "Their profile page stops working, and their projects and opportunities are hidden with it.",
            "Their account stays active: they can sign in, edit and publish, but nothing shows until the profile is restored.",
            "Each project and opportunity keeps its own status. Nothing is deleted.",
          ]}
          confirmLabel="Remove profile"
          danger
          reasonLabel="Reason (sent to the founder)"
          email={{
            subject: "Your profile on Fursah House was removed",
            lines: [
              `We removed “${founder.name}” from public view.`,
              "Reason: {reason}",
              "If you think this was a mistake, you can ask us to reconsider. (Button: Request reconsideration)",
            ],
          }}
        />
      )}
      {founder.profileRemoved && (
        <DecisionButton
          {...common}
          action="restore_content"
          trigger="Restore profile"
          variant="outline"
          title={`Restore ${founder.name}’s profile?`}
          effects={[
            founder.restricted
              ? "The account is still restricted, so everything stays hidden until it’s reinstated."
              : "Their profile and items become visible again, except items removed separately.",
          ]}
          confirmLabel="Restore"
          reasonLabel="Reason (recorded in activity)"
          email={null}
        />
      )}
      {founder.restricted ? (
        <DecisionButton
          {...common}
          action="reinstate_account"
          trigger="Reinstate account"
          variant="dark"
          title={`Reinstate ${founder.name}’s account?`}
          effects={[
            founder.profileRemoved
              ? "Their profile stays removed, so their content stays hidden until it’s restored."
              : "Their published profile and content become visible again.",
            ...(removedItems > 0
              ? [
                  `${plural(removedItems, "item stays", "items stay")} removed. Restore them separately if needed.`,
                ]
              : []),
          ]}
          confirmLabel="Reinstate account"
          reasonLabel="Reason (sent to the founder)"
          email={{
            subject: "Your Fursah House account has been reinstated",
            lines: [
              "Your account is active again and your published pages are visible.",
              "Note: {reason}",
            ],
          }}
        />
      ) : (
        <DecisionButton
          {...common}
          action="restrict_account"
          trigger="Restrict account"
          variant="outlineDanger"
          title={`Restrict ${founder.name}’s account?`}
          effects={[
            `Their profile, ${plural(founder.publishedProjects, "published project", "published projects")} and ${plural(founder.publishedOpportunities, "published opportunity", "published opportunities")} are hidden while restricted.`,
            "They can sign in but can’t publish.",
            "Reinstating restores published content, except items removed separately.",
          ]}
          confirmLabel="Restrict account"
          danger
          reasonLabel="Reason (sent to the founder)"
          email={{
            subject: "Your Fursah House account has been restricted",
            lines: [
              "Your profile and published content are hidden while your account is restricted.",
              "Reason: {reason}",
              "If you think this was a mistake, you can ask us to reconsider. (Button: Request reconsideration)",
            ],
          }}
        />
      )}
    </div>
  );
}
