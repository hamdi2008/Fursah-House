"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  deleteDraft,
  publishOpportunity,
  publishProfile,
  publishProject,
  setOpportunityStatus,
  unpublishItem,
  type ActionResult,
} from "@/app/dashboard/actions";
import { ResendButton } from "@/components/auth/ResendButton";
import { CopyLink } from "@/components/public/CopyLink";
import { Banner } from "@/components/forms/Field";
import type { Moderation } from "@/lib/data/dashboard";
import { Badge, type BadgeKind } from "./Badge";
import { ConfirmDialog, NewOpportunityButton, useAction } from "./Controls";
import styles from "./Dashboard.module.css";

// Approved wording; the reason for a hold is never shown to the founder.
const HELD_FIRST =
  "Thanks. Your submission needs a quick review before it goes live. We’ll email you.";
const HELD_CHANGES =
  "Thanks. Your latest changes need a quick review before they go live. Your page keeps showing the previous version. We’ll email you.";

export type PanelItem =
  | { kind: "profile"; id: string }
  | { kind: "project"; id: string; linked: { id: string; title: string; status: string }[] }
  | { kind: "opportunity"; id: string; status: "open" | "paused" | "closed" };

/**
 * The sticky publish panel beside each editor. Edits autosave as private changes; nothing goes
 * public until the founder presses Publish / Publish changes here.
 */
export function PublishPanel({
  item,
  publication,
  changed,
  url,
  missing,
  verified,
  blocked,
  flush,
  extra,
  held = null,
  removed = null,
}: {
  item: PanelItem;
  publication: "never" | "published" | "unpublished";
  changed: boolean;
  /** Public URL once the item has a slug. */
  url: string | null;
  missing: string[];
  verified: boolean;
  /** Account can't publish (restricted or deletion requested). */
  blocked: boolean;
  flush: () => Promise<boolean>;
  extra?: ReactNode;
  /** An automated check is holding the first publication or the latest changes for review. */
  held?: "first" | "changes" | null;
  /** Removed by an admin: hidden whatever the founder does, until restored. */
  removed?: Moderation;
}) {
  const { run, pending, error } = useAction();
  const [confirm, setConfirm] = useState<"unpublish" | "delete" | null>(null);
  const live = publication === "published";
  const isOpp = item.kind === "opportunity";
  const noun = item.kind === "project" ? "business or project" : item.kind;

  const badge: BadgeKind = removed
    ? "removed"
    : held
      ? "review"
      : publication === "never"
        ? "draft"
        : !live
          ? "unpublished"
          : isOpp
            ? item.status
            : "published";
  const head = removed
    ? "Removed by Fursah House"
    : held === "first"
      ? "In review"
      : held === "changes" && !changed
        ? "Changes in review"
        : publication === "never"
          ? "Not public yet"
          : !live
            ? "Not public"
            : changed
              ? "You have unpublished changes"
              : "Live";
  const body = removed
    ? "It’s hidden from public view. We emailed you the reason. You can still edit and publish changes; they stay hidden until it’s restored."
    : held === "first"
      ? HELD_FIRST
      : held === "changes" && !changed
        ? HELD_CHANGES
        : publication === "never"
          ? `Publishing makes this ${noun} public right away${item.kind === "profile" ? "" : " and adds it to Explore"}.`
          : !live
            ? "Publish it again to put it back at the same link."
            : changed
              ? "Your public page shows the older version until you publish your changes."
              : isOpp && item.status !== "open"
                ? "The page stays up for reference. Responses are off."
                : "Edits save automatically as unpublished changes.";

  const needsPublish = publication !== "published" || changed;
  const canPublish = needsPublish && missing.length === 0 && verified && !blocked;

  function publish() {
    run(
      async () => {
        if (!(await flush()))
          return {
            ok: false,
            message: "Some changes haven’t saved yet. Check your connection and try again.",
          };
        const res: ActionResult =
          item.kind === "profile"
            ? await publishProfile()
            : item.kind === "project"
              ? await publishProject(item.id)
              : await publishOpportunity(item.id);
        return res;
      },
      (res) =>
        res.held
          ? publication === "published"
            ? HELD_CHANGES
            : HELD_FIRST
          : publication === "published"
            ? "Changes published."
            : "Published. It’s live now.",
    );
  }

  return (
    <aside className={styles.publishPanel} aria-labelledby="publish-h">
      <div className={styles.panelHead}>
        <h2 id="publish-h" className={styles.panelTitle}>
          {head}
        </h2>
        <Badge kind={badge} />
      </div>
      <p className={styles.panelBody}>{body}</p>

      {removed && (
        <Link href={`/dashboard/reconsider/${removed.decisionId}`} className={styles.panelLink}>
          {removed.appealStatus ? "See your reconsideration request" : "Ask us to reconsider"}{" "}
          <span aria-hidden="true">→</span>
        </Link>
      )}

      {url && live && !removed && <CopyLink url={url} label="Public link" />}

      {needsPublish && (
        <>
          {!verified && (
            <div className={styles.panelNote}>
              <p>
                <strong>Verify your email to publish.</strong> Your work is saved.
              </p>
              <ResendButton />
            </div>
          )}
          {blocked && (
            <p className={styles.panelNote}>Your account can&rsquo;t publish right now.</p>
          )}
          {missing.length > 0 && (
            <div>
              <p className={styles.missingHead}>Finish these to publish:</p>
              <ul className={styles.missingList}>
                {missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {error && <Banner>{error}</Banner>}
          <button
            type="button"
            className={`btn btn-primary ${styles.panelPrimary}`}
            onClick={publish}
            aria-disabled={!canPublish}
            disabled={pending || !canPublish}
          >
            {pending
              ? "Publishing…"
              : publication === "published"
                ? "Publish changes"
                : publication === "unpublished"
                  ? "Publish again"
                  : "Publish"}
          </button>
        </>
      )}

      {live && url && !removed && (
        <a href={url} target="_blank" rel="noopener noreferrer" className={styles.panelLink}>
          View public page <span aria-hidden="true">↗</span>
          <span className="visually-hidden"> (opens in a new tab)</span>
        </a>
      )}

      {isOpp && publication !== "never" && (
        <fieldset className={styles.segment}>
          <legend className={styles.segmentLegend}>Status</legend>
          <div className={styles.segmentTrack}>
            {(["open", "paused", "closed"] as const).map((s) => (
              <label
                key={s}
                className={`${styles.segmentOpt} ${item.status === s ? styles.segmentOn : ""}`}
              >
                <input
                  type="radio"
                  name="opp-status"
                  value={s}
                  checked={item.status === s}
                  className="visually-hidden"
                  onChange={() =>
                    run(
                      () => setOpportunityStatus(item.id, s),
                      s === "open"
                        ? "Open. People can respond."
                        : s === "paused"
                          ? "Paused. Responses are off."
                          : "Closed. The page stays up without Respond.",
                    )
                  }
                />
                {s === "open" ? "Open" : s === "paused" ? "Paused" : "Closed"}
              </label>
            ))}
          </div>
          <p className={styles.panelSmall}>
            Open: people can respond. Paused or Closed: the page stays up, responses are off, and it
            leaves Explore.
          </p>
        </fieldset>
      )}

      {item.kind === "project" && live && (
        <div className={styles.linked}>
          <p className={styles.missingHead}>Linked opportunities</p>
          {item.linked.length === 0 ? (
            <p className={styles.panelSmall}>None yet.</p>
          ) : (
            <ul className={styles.missingList}>
              {item.linked.map((l) => (
                <li key={l.id}>
                  <Link href={`/dashboard/opportunities/${l.id}`}>{l.title}</Link> · {l.status}
                </li>
              ))}
            </ul>
          )}
          <NewOpportunityButton
            projectId={item.id}
            className={styles.panelLinkBtn}
            label="+ Post an opportunity for this business or project"
          />
        </div>
      )}

      {extra}

      <div className={styles.panelFoot}>
        {item.kind !== "profile" && live && (
          <button
            type="button"
            className={styles.quietLink}
            onClick={() => setConfirm("unpublish")}
          >
            Unpublish {noun}
          </button>
        )}
        {item.kind !== "profile" && publication === "never" && (
          <button type="button" className={styles.quietLink} onClick={() => setConfirm("delete")}>
            Delete draft
          </button>
        )}
      </div>

      {item.kind !== "profile" && (
        <ConfirmDialog
          open={confirm !== null}
          title={confirm === "delete" ? "Delete this draft?" : `Unpublish this ${noun}?`}
          body={
            confirm === "delete" ? (
              <p>
                It hasn&rsquo;t been published, so nobody else has seen it. This can&rsquo;t be
                undone.
              </p>
            ) : (
              <p>
                Its page will stop being public and it will leave Explore. Nothing is deleted, and
                you can publish it again at the same link.
                {item.kind === "project" &&
                  " Its opportunities stay on your profile without the link."}
              </p>
            )
          }
          confirmLabel={confirm === "delete" ? "Delete draft" : "Unpublish"}
          danger={confirm === "delete"}
          busy={pending}
          error={error}
          onConfirm={() =>
            confirm === "delete"
              ? run(() => deleteDraft(item.kind as "project" | "opportunity", item.id))
              : run(
                  () => unpublishItem(item.kind as "project" | "opportunity", item.id),
                  "Unpublished. It’s no longer public.",
                  () => setConfirm(null),
                )
          }
          onClose={() => setConfirm(null)}
        />
      )}
    </aside>
  );
}
