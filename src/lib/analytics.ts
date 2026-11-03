// Google Analytics 4, only after the visitor allows it (opt-in everywhere, so the same rule works
// for visitors in every country). Nothing personal is ever sent:
//   - page paths are generalised (no names in slugs, no IDs, no query strings) and only public
//     and sign-up pages are measured; dashboards, admin, links from emails and APIs never are;
//   - page titles are generic (titles contain founders' names);
//   - the referrer is reduced to its origin;
//   - event parameters are a fixed, short vocabulary (see safeParams).
// No user ID, Google signals or ad features. The choice is kept in a first-party cookie.

export const CONSENT_COOKIE = "fh_analytics";
/** About six months; then the visitor is asked again. */
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 180;
export type Consent = "granted" | "denied";

/** Fired on window by the footer's "Cookie settings" button to show the choice again. */
export const CONSENT_OPEN_EVENT = "fh:consent-open";

/** The GA4 measurement ID (G-XXXXXXX), or null when analytics isn't configured. */
export function measurementId(raw = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID): string | null {
  const id = (raw ?? "").trim();
  return /^G-[A-Z0-9]{4,16}$/.test(id) ? id : null;
}

type Page = { path: string; title: string };

const PAGES: [RegExp, Page][] = [
  [/^\/$/, { path: "/", title: "Home" }],
  [/^\/founders\/[^/]+$/, { path: "/founders/:founder", title: "Founder profile" }],
  [/^\/projects\/[^/]+$/, { path: "/projects/:project", title: "Project" }],
  [/^\/opportunities\/[^/]+$/, { path: "/opportunities/:opportunity", title: "Opportunity" }],
  [/^\/privacy$/, { path: "/privacy", title: "Privacy Policy" }],
  [/^\/terms$/, { path: "/terms", title: "Terms of Use" }],
  [/^\/join$/, { path: "/join", title: "Join as a Founder" }],
  [/^\/login$/, { path: "/login", title: "Log in" }],
  [/^\/verify$/, { path: "/verify", title: "Check your email" }],
  [/^\/verified$/, { path: "/verified", title: "Email verified" }],
];

/** The generalised page to report for a pathname, or null if the page is never measured. */
export function analyticsPage(pathname: string): Page | null {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return PAGES.find(([re]) => re.test(clean))?.[1] ?? null;
}

/** Only the origin of where the visitor came from (never a full URL, which can hold anything). */
export function referrerOrigin(referrer: string, ownOrigin: string): string | undefined {
  try {
    const origin = new URL(referrer).origin;
    return origin === ownOrigin || origin === "null" ? undefined : origin;
  } catch {
    return undefined;
  }
}

export type EventName = "search" | "select_content" | "sign_up" | "respond_click";
type Param = string | number | boolean;

const ALLOWED: Record<string, (v: Param) => boolean> = {
  search_scope: (v) => ["opportunities", "founders", "projects"].includes(String(v)),
  content_type: (v) => ["opportunity", "founder", "project"].includes(String(v)),
  method: (v) => ["email", "link"].includes(String(v)),
  has_query: (v) => typeof v === "boolean",
  filters_used: (v) => typeof v === "boolean",
  location: (v) => /^[a-z_]{1,24}$/.test(String(v)),
};

/** Drops anything outside the fixed vocabulary, so free text can't reach Google by mistake. */
export function safeParams(params: Record<string, Param | undefined>): Record<string, Param> {
  const out: Record<string, Param> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && ALLOWED[k]?.(v)) out[k] = v;
  }
  return out;
}

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    gtag?: Gtag;
    dataLayer?: unknown[];
  }
}

export function readConsent(): Consent | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${CONSENT_COOKIE}=(granted|denied)`));
  return (m?.[1] as Consent | undefined) ?? null;
}

/** Sends an event if (and only if) the visitor allowed analytics and it's loaded. */
export function trackEvent(name: EventName, params: Record<string, Param | undefined> = {}) {
  try {
    if (readConsent() !== "granted" || !window.gtag) return;
    if (!analyticsPage(window.location.pathname)) return;
    window.gtag("event", name, safeParams(params));
  } catch {
    // Measurement never gets in the way.
  }
}
