"use client";

import { trackRespond } from "@/lib/track";
import { useEffect, useState } from "react";
import {
  CATEGORY_STYLE,
  NO_GUARANTEE,
  RESPOND_LABEL,
  firstName,
  firstSentence,
  formatDate,
  host,
} from "@/lib/content";
import type { PublicOpportunity } from "@/lib/data/public";
import { CompensationPill, StatusPill } from "./Bits";
import { opportunityLocation } from "./Cards";
import { CopyLink } from "./CopyLink";
import styles from "./Detail.module.css";

/** The response card: an outbound email or link. Fursah House never receives the response. */
export function RespondCard({
  opportunity: o,
  founderName,
  shareUrl,
  preview,
}: {
  opportunity: PublicOpportunity;
  founderName: string;
  shareUrl: string;
  preview?: boolean;
}) {
  const [emailCopied, setEmailCopied] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (emailCopied === "idle") return;
    const t = setTimeout(() => setEmailCopied("idle"), 2200);
    return () => clearTimeout(t);
  }, [emailCopied]);

  const first = firstName(founderName);
  const isEmail = o.responseType === "email";
  const dest = o.responseDestination ?? "";
  const href = isEmail
    ? `mailto:${dest}?subject=${encodeURIComponent(`Re: ${o.title} (Fursah House)`)}`
    : dest;
  const label = o.responseLabel || RESPOND_LABEL;
  const loc = opportunityLocation(o);
  const soft = CATEGORY_STYLE[o.category]?.soft ?? "#F4EDE0";

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(dest);
      setEmailCopied("copied");
    } catch {
      setEmailCopied("failed");
    }
  }

  return (
    <aside
      id={preview ? undefined : "respond-card"}
      className={styles.respond}
      aria-labelledby="respond-title"
    >
      <div className={styles.respondHead}>
        <h2 id="respond-title" className={styles.respondTitle}>
          Take the next step
        </h2>
        <StatusPill status={o.status} />
      </div>
      <div className={styles.receiveBox} style={{ background: soft }}>
        <p className={styles.receiveHead}>
          <span className={styles.receiveLabel}>You receive</span>
          {o.compensation && <CompensationPill compensation={o.compensation} />}
        </p>
        <p className={styles.receiveText}>{firstSentence(o.gain)}</p>
      </div>
      <dl className={styles.facts}>
        {loc && (
          <div>
            <dt>Location</dt>
            <dd>{loc}</dd>
          </div>
        )}
        {o.deadline && (
          <div>
            <dt>{o.status === "closed" ? "Closed" : "Deadline"}</dt>
            <dd>{formatDate(o.deadline)}</dd>
          </div>
        )}
        <div>
          <dt>Respond by</dt>
          <dd>{isEmail ? "Email" : "External website"}</dd>
        </div>
      </dl>

      {o.status === "open" && dest ? (
        <div className={styles.respondAction}>
          {preview ? (
            <span className={`btn btn-primary ${styles.respondButton}`}>
              {label} <span aria-hidden="true">↗</span>
            </span>
          ) : (
            <a
              className={`btn btn-primary ${styles.respondButton}`}
              href={href}
              {...(isEmail ? {} : { target: "_blank", rel: "noopener noreferrer nofollow" })}
              onClick={() => trackRespond(o.id, isEmail ? "email" : "link")}
            >
              {label} <span aria-hidden="true">↗</span>
              <span className="visually-hidden">
                {isEmail ? " (opens your email app)" : ` (opens ${host(dest)} in a new tab)`}
              </span>
            </a>
          )}
          <p className={styles.respondLine}>
            {isEmail ? (
              <>
                Opens your email app with a message addressed to <strong>{dest}</strong>
              </>
            ) : (
              <>
                You&rsquo;ll continue to an external website, <strong>{host(dest)}</strong>, in a
                new tab
              </>
            )}
          </p>
          {isEmail && !preview && (
            <button type="button" className={styles.copyEmail} onClick={copyEmail}>
              {emailCopied === "copied" ? "Email copied ✓" : "Copy email address"}
            </button>
          )}
          <p role="status" className="status-text">
            {emailCopied === "failed" ? `Couldn’t copy. The address is ${dest}.` : ""}
          </p>
          <p className={styles.small}>
            {isEmail
              ? `No account needed. Your email goes straight to ${first}; Fursah House doesn’t receive it.`
              : `No account needed. ${first} chose this website, and Fursah House doesn’t receive what you send there.`}
          </p>
        </div>
      ) : (
        <div className={styles.inactiveCta}>
          <p className={styles.inactiveTitle}>
            {o.status === "paused" ? "Responses paused" : "No longer taking responses"}
          </p>
          <p className={styles.small}>
            {o.status === "paused"
              ? `${first} isn’t taking responses right now. Check back later.`
              : "This opportunity is closed, so responding isn’t available."}
          </p>
        </div>
      )}
      <p className={styles.small}>{NO_GUARANTEE}</p>
      <div className={styles.respondShare}>
        <CopyLink url={shareUrl} label="Share this opportunity" disabled={preview} />
      </div>
    </aside>
  );
}
