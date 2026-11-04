"use client";

import { useEffect, useState } from "react";
import { trackRespond } from "@/lib/track";
import { RESPOND_LABEL, host } from "@/lib/content";
import type { PublicOpportunity } from "@/lib/data/public";
import { CompensationPill } from "./Bits";
import styles from "./MobileRespondBar.module.css";

/**
 * Below 1000px: a fixed bottom bar that appears while the Respond card is off screen.
 * Paused and Closed opportunities get a status note instead of a button.
 */
export function MobileRespondBar({ opportunity: o }: { opportunity: PublicOpportunity }) {
  const [cardVisible, setCardVisible] = useState(true);

  useEffect(() => {
    const card = document.getElementById("respond-card");
    if (!card || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => setCardVisible(e.isIntersecting), {
      threshold: 0,
    });
    io.observe(card);
    return () => io.disconnect();
  }, []);

  const isOpen = o.status === "open" && !!o.responseDestination;
  const isEmail = o.responseType === "email";
  const dest = o.responseDestination ?? "";
  const href = isEmail
    ? `mailto:${dest}?subject=${encodeURIComponent(`Re: ${o.title} (Fursah House)`)}`
    : dest;

  return (
    <>
      {/* Reserves space so the bar never covers the end of the page. */}
      <div aria-hidden="true" className={styles.spacer} />
      <div
        className={`${styles.bar} ${cardVisible ? styles.hidden : ""}`}
        aria-hidden={cardVisible}
      >
        {isOpen ? (
          <>
            <p className={styles.receive}>
              <span className={styles.receiveLabel}>You receive</span>
              {o.compensation && <CompensationPill compensation={o.compensation} />}
            </p>
            <a
              className={`btn btn-primary ${styles.button}`}
              href={href}
              tabIndex={cardVisible ? -1 : 0}
              {...(isEmail ? {} : { target: "_blank", rel: "noopener noreferrer nofollow" })}
              onClick={() => trackRespond(o.id, isEmail ? "email" : "link")}
            >
              {o.responseLabel || RESPOND_LABEL} <span aria-hidden="true">↗</span>
              <span className="visually-hidden">
                {isEmail ? " (opens your email app)" : ` (opens ${host(dest)} in a new tab)`}
              </span>
            </a>
          </>
        ) : (
          <p className={styles.note}>
            <strong>{o.status === "paused" ? "Paused." : "Closed."}</strong>{" "}
            {o.status === "paused"
              ? "Responses are paused for now."
              : "This opportunity is closed."}
          </p>
        )}
      </div>
    </>
  );
}
