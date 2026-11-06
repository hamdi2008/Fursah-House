"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/brand/Logo";
import {
  INSTALL_KEY,
  SHOW_DELAY_MS,
  isPromptPage,
  markShown,
  mayOffer,
  parseState,
  platformOf,
  recordPage,
  type InstallState,
  type Platform,
} from "@/lib/pwa/install";
import styles from "./InstallPrompt.module.css";

/** Chrome's install event (not in TypeScript's DOM types). */
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function load(): InstallState {
  try {
    return parseState(localStorage.getItem(INSTALL_KEY));
  } catch {
    return parseState(null);
  }
}

function save(s: InstallState) {
  try {
    localStorage.setItem(INSTALL_KEY, JSON.stringify(s));
  } catch {
    // Without storage the tip simply never qualifies (no visit count).
  }
}

function update(change: (s: InstallState) => InstallState) {
  const next = change(load());
  save(next);
  return next;
}

function runningInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Something else needs the visitor: a form field in use, a dialog, or the analytics choice. */
function busy() {
  const el = document.activeElement;
  return (
    (el instanceof HTMLElement && el.matches("input, textarea, select, [contenteditable]")) ||
    !!document.querySelector("dialog[open], [role='dialog'], [aria-modal='true'], #consent-title")
  );
}

/**
 * A small, dismissible "Add to Home Screen" tip for returning phone visitors (rules in
 * lib/pwa/install.ts). On Android it opens the browser's own install dialog when offered,
 * otherwise it explains the menu; on iPhone and iPad it explains Safari's Share button.
 */
export function InstallPrompt() {
  const pathname = usePathname();
  const [platform, setPlatform] = useState<Platform>(null);
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState(false);
  const deferred = useRef<InstallEvent | null>(null);
  const eligible = useRef(false);

  // Once per page load: count the visit and listen for the browser's install events.
  useEffect(() => {
    if (runningInstalled()) return;
    const p = platformOf(navigator.userAgent, navigator.maxTouchPoints);
    if (!p) return;
    const s = update((s) => recordPage(s, Date.now()));
    eligible.current = mayOffer(s);
    const t = setTimeout(() => setPlatform(p), 0);

    const onPrompt = (e: Event) => {
      // Keep Chrome's own banner unless the tip is about to offer the same thing.
      if (!eligible.current) return;
      e.preventDefault();
      deferred.current = e as InstallEvent;
    };
    const onInstalled = () => {
      update((s) => ({ ...s, installed: true }));
      eligible.current = false;
      setOpen(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      clearTimeout(t);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // Later page views in the same visit only refresh the time of the last page.
  const firstPath = useRef(true);
  useEffect(() => {
    if (firstPath.current) {
      firstPath.current = false;
      return;
    }
    if (platform) update((s) => ({ ...s, last: Date.now() }));
  }, [pathname, platform]);

  // After a short delay on a public browsing page, if nothing else needs the visitor.
  useEffect(() => {
    if (!platform || !isPromptPage(pathname)) {
      const t = setTimeout(() => setOpen(false), 0);
      return () => clearTimeout(t);
    }
    if (!eligible.current) return;
    const t = setTimeout(() => {
      if (busy() || !mayOffer(load())) return;
      update(markShown);
      eligible.current = false;
      setOpen(true);
    }, SHOW_DELAY_MS);
    return () => clearTimeout(t);
  }, [platform, pathname]);

  if (!open || !platform) return null;

  const dismiss = () => {
    update((s) => ({ ...s, dismissed: true }));
    setOpen(false);
  };

  const add = async () => {
    const e = deferred.current;
    if (platform === "android" && e) {
      deferred.current = null;
      try {
        await e.prompt();
        const { outcome } = await e.userChoice;
        update((s) =>
          outcome === "accepted" ? { ...s, installed: true } : { ...s, dismissed: true },
        );
        setOpen(false);
        return;
      } catch {
        // Fall back to the written steps.
      }
    }
    setSteps(true);
  };

  return (
    <section className={styles.tip} aria-labelledby="install-title">
      <div className={styles.inner}>
        <LogoMark className={styles.mark} />
        <div className={styles.text}>
          <p id="install-title" className={styles.title}>
            Keep Fursah House one tap away
          </p>
          {steps ? (
            <p className={styles.body}>
              {platform === "ios" ? (
                <>
                  Tap <ShareIcon /> <strong>Share</strong> in Safari&rsquo;s toolbar, then choose{" "}
                  <strong>Add to Home Screen</strong>.
                </>
              ) : (
                <>
                  Open your browser&rsquo;s menu <strong aria-label="(three dots)">⋮</strong>, then
                  choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </>
              )}
            </p>
          ) : (
            <p className={styles.body}>
              Add Fursah House to your Home Screen to discover founders, businesses, and
              opportunities anytime.
            </p>
          )}
          {!steps && (
            <div className={styles.actions}>
              <button type="button" className="btn btn-dark" onClick={() => void add()}>
                Add to Home Screen
              </button>
              <span className={styles.note}>No app store needed.</span>
            </div>
          )}
        </div>
        <button type="button" className={styles.close} onClick={dismiss} aria-label="Close">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path
              d="m5 5 10 10M15 5 5 15"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </section>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 20 20" className={styles.share} aria-hidden="true">
      <path
        d="M10 2.5v10M6.5 6 10 2.5 13.5 6M6 9H4.5v8.5h11V9H14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
