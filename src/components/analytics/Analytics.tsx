"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useToast } from "@/components/ui/Toast";
import {
  CONSENT_COOKIE,
  CONSENT_MAX_AGE,
  CONSENT_OPEN_EVENT,
  analyticsPage,
  readConsent,
  referrerOrigin,
  trackEvent,
  type Consent,
} from "@/lib/analytics";
import styles from "./Analytics.module.css";
import footerStyles from "./ConsentSettings.module.css";

// The saved choice lives in a cookie; components re-read it when it changes.
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function saveConsent(value: Consent) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${value}; Max-Age=${CONSENT_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
  listeners.forEach((l) => l());
  // The same cookie again from the server, so Safari keeps it for the full six months.
  void fetch("/api/consent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value }),
    keepalive: true,
  }).catch(() => undefined);
}

/** Removes Google Analytics cookies (on this host and its parent domain) after a "no". */
function clearAnalyticsCookies() {
  const host = window.location.hostname;
  const domains = ["", host, `.${host}`, `.${host.split(".").slice(-2).join(".")}`];
  for (const name of document.cookie.split("; ").map((c) => c.split("=")[0])) {
    if (!/^_ga(_|$)/.test(name)) continue;
    for (const d of domains) {
      document.cookie = `${name}=; Max-Age=0; Path=/${d ? `; Domain=${d}` : ""}`;
    }
  }
}

function loadGoogleAnalytics(id: string) {
  if (window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // gtag.js expects the arguments object itself.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  window.gtag("js", new Date());
  window.gtag("config", id, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    // About 13 months, rather than Google's default of two years.
    cookie_expires: 60 * 60 * 24 * 395,
    cookie_flags: window.location.protocol === "https:" ? "SameSite=Lax;Secure" : "SameSite=Lax",
    page_location: `${window.location.origin}/`,
    page_title: "Fursah House",
  });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(script);
}

/**
 * The analytics choice and, once allowed, Google Analytics 4. Nothing from Google loads until the
 * visitor chooses "Allow analytics". The banner is a non-modal region at the end of the page; page
 * content keeps room above it so nothing focused is hidden behind it.
 */
export function Analytics({ measurementId }: { measurementId: string }) {
  const pathname = usePathname();
  const toast = useToast();
  // undefined while server rendering: the banner only ever appears in the browser.
  const consent = useSyncExternalStore<Consent | null | undefined>(
    subscribe,
    readConsent,
    () => undefined,
  );
  const [open, setOpen] = useState(false);
  const bannerRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLParagraphElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (consent === "granted") loadGoogleAnalytics(measurementId);
  }, [consent, measurementId]);

  useEffect(() => {
    const reopen = () => {
      returnFocus.current = document.activeElement as HTMLElement | null;
      setOpen(true);
      requestAnimationFrame(() => titleRef.current?.focus());
    };
    window.addEventListener(CONSENT_OPEN_EVENT, reopen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, reopen);
  }, []);

  // One generalised page view per page, only for measured pages.
  useEffect(() => {
    if (consent !== "granted" || !window.gtag) return;
    const origin = window.location.origin;
    const page = analyticsPage(pathname);
    if (!page) {
      window.gtag("set", { page_location: `${origin}/private`, page_title: "Private page" });
      return;
    }
    const params = {
      page_location: origin + page.path,
      page_title: page.title,
      page_referrer:
        lastPath.current === null
          ? referrerOrigin(document.referrer, origin)
          : origin + lastPath.current,
    };
    lastPath.current = page.path;
    window.gtag("set", params);
    window.gtag("event", "page_view", params);
  }, [consent, pathname]);

  const showBanner = open || (consent === null && analyticsPage(pathname) !== null);

  // Keep page content (and anything focused) clear of the banner.
  useEffect(() => {
    const el = bannerRef.current;
    const root = document.documentElement;
    if (!showBanner || !el) return;
    const apply = () => {
      const h = `${el.offsetHeight + 16}px`;
      root.style.scrollPaddingBottom = h;
      document.body.style.paddingBottom = h;
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.scrollPaddingBottom = "";
      document.body.style.paddingBottom = "";
    };
  }, [showBanner]);

  const choose = useCallback(
    (value: Consent) => {
      saveConsent(value);
      setOpen(false);
      const flags = window as unknown as Record<string, boolean>;
      if (value === "granted") {
        flags[`ga-disable-${measurementId}`] = false;
        if (window.gtag) window.gtag("consent", "update", { analytics_storage: "granted" });
        toast("Analytics allowed. Thank you.");
      } else {
        if (window.gtag) window.gtag("consent", "update", { analytics_storage: "denied" });
        flags[`ga-disable-${measurementId}`] = true;
        clearAnalyticsCookies();
        toast("Analytics is off.");
      }
      returnFocus.current?.focus();
      returnFocus.current = null;
    },
    [measurementId, toast],
  );

  if (!showBanner) return null;
  return (
    <section ref={bannerRef} className={styles.banner} aria-labelledby="consent-title">
      <div className={styles.inner}>
        <div className={styles.text}>
          <p id="consent-title" ref={titleRef} tabIndex={-1} className={styles.title}>
            Help us improve Fursah House?
          </p>
          <p className={styles.body}>
            With your permission we use Google Analytics cookies to count visits and see which pages
            help people. It stays off unless you allow it, and we never send your name, email or
            anything you write. <Link href="/privacy#cookies">How we use analytics</Link>
            {consent && (
              <>
                {" "}
                <span className={styles.current}>
                  Currently: {consent === "granted" ? "allowed" : "off"}.
                </span>
              </>
            )}
          </p>
        </div>
        <div className={styles.actions}>
          <button type="button" className="btn btn-dark" onClick={() => choose("granted")}>
            Allow analytics
          </button>
          <button type="button" className="btn btn-dark" onClick={() => choose("denied")}>
            No thanks
          </button>
        </div>
      </div>
    </section>
  );
}

/** Footer link that shows the analytics choice again. */
export function ConsentSettingsButton() {
  return (
    <button
      type="button"
      className={footerStyles.button}
      onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}
    >
      Cookie settings
    </button>
  );
}

/** Records a completed sign-up (a verified email) once per browser session, if allowed. */
export function TrackSignUp() {
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        if (sessionStorage.getItem("fh_signup_tracked")) return;
        sessionStorage.setItem("fh_signup_tracked", "1");
      } catch {
        // Without storage, a reload may count twice; that's acceptable.
      }
      trackEvent("sign_up", { method: "email" });
    }, 0);
    return () => clearTimeout(t);
  }, []);
  return null;
}
