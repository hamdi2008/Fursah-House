// When to suggest adding Fursah House to the Home Screen. A small tip, never a recurring popup:
//   - phones and tablets only, in a browser that can install (not inside Instagram and the like);
//   - from the second distinct visit (30 minutes apart, like an analytics session), not the
//     second page view;
//   - only on public browsing pages, never during sign-up, log in, onboarding or the dashboard;
//   - at most once per visit and on three visits in all; closing it once means never again.
// The state lives only in this browser's localStorage.

export const INSTALL_KEY = "fh_install";
/** A gap this long since the last page starts a new visit. */
export const VISIT_GAP_MS = 30 * 60 * 1000;
/** Show from this visit onwards. */
export const FIRST_VISIT_SHOWN = 2;
/** Stop after the tip has appeared on this many visits without being used. */
export const MAX_SHOWS = 3;
/** Wait this long on a page before showing the tip. */
export const SHOW_DELAY_MS = 4000;

export type InstallState = {
  visits: number;
  /** Last page load (ms since epoch). */
  last: number;
  /** The visit number the tip last appeared on, and on how many visits in all. */
  shownVisit: number;
  shows: number;
  dismissed: boolean;
  installed: boolean;
};

export const EMPTY_STATE: InstallState = {
  visits: 0,
  last: 0,
  shownVisit: 0,
  shows: 0,
  dismissed: false,
  installed: false,
};

export type Platform = "ios" | "android" | null;

/** iPhone/iPad or Android in a real browser; null for computers and in-app browsers. */
export function platformOf(ua: string, maxTouchPoints = 0): Platform {
  // In-app browsers (Instagram, Facebook, TikTok, LinkedIn, Android WebViews) can't install.
  if (/Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|LinkedInApp|Snapchat|Line\/|; wv\)/i.test(ua))
    return null;
  if (/iPhone|iPad|iPod/.test(ua)) return "ios";
  // iPadOS reports itself as a Mac; touch gives it away.
  if (/Macintosh/.test(ua) && maxTouchPoints > 1) return "ios";
  if (/Android/.test(ua)) return "android";
  return null;
}

/** Public browsing pages: home and Explore, founder profiles, business and project pages. */
export function isPromptPage(pathname: string): boolean {
  return pathname === "/" || /^\/(founders|projects)\/[^/]+\/?$/.test(pathname);
}

export function parseState(raw: string | null): InstallState {
  try {
    const v = JSON.parse(raw ?? "") as Partial<InstallState>;
    return {
      visits: Number.isFinite(v.visits) ? Number(v.visits) : 0,
      last: Number.isFinite(v.last) ? Number(v.last) : 0,
      shownVisit: Number.isFinite(v.shownVisit) ? Number(v.shownVisit) : 0,
      shows: Number.isFinite(v.shows) ? Number(v.shows) : 0,
      dismissed: v.dismissed === true,
      installed: v.installed === true,
    };
  } catch {
    return { ...EMPTY_STATE };
  }
}

/** Records a page load: a new visit if it's the first, or the last page was long enough ago. */
export function recordPage(s: InstallState, now: number): InstallState {
  const newVisit = s.visits === 0 || now - s.last >= VISIT_GAP_MS;
  return { ...s, visits: newVisit ? s.visits + 1 : s.visits, last: now };
}

/** Whether the tip may appear now (the page and platform are checked separately). */
export function mayOffer(s: InstallState): boolean {
  return (
    !s.dismissed &&
    !s.installed &&
    s.visits >= FIRST_VISIT_SHOWN &&
    s.shownVisit !== s.visits &&
    s.shows < MAX_SHOWS
  );
}

export function markShown(s: InstallState): InstallState {
  return { ...s, shownVisit: s.visits, shows: s.shows + 1 };
}
