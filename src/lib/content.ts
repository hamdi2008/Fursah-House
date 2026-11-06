// Fixed product vocabulary from the approved design (categories, stages, compensation) and
// small display helpers shared by public pages, previews and forms.

export const CATEGORIES = [
  "Paid Work",
  "Cofounders",
  "Partnerships",
  "Early Users",
  "Customers",
  "Support",
  "Other",
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Tag background, tag text, soft tint. */
export const CATEGORY_STYLE: Record<Category, { bg: string; fg: string; soft: string }> = {
  "Paid Work": { bg: "#3A4BDB", fg: "#FFFFFF", soft: "#E4E7FB" },
  Cofounders: { bg: "#1B1736", fg: "#FBF5EA", soft: "#E7E5EE" },
  Partnerships: { bg: "#8FD3B6", fg: "#1B1736", soft: "#E3F5ED" },
  "Early Users": { bg: "#E5533D", fg: "#1B1736", soft: "#FBE1DB" },
  Customers: { bg: "#F6B43C", fg: "#1B1736", soft: "#FDF0D5" },
  Support: { bg: "#F2A7C3", fg: "#1B1736", soft: "#FCE9F1" },
  Other: { bg: "#E6DDCC", fg: "#1B1736", soft: "#F4EDE0" },
};

export const COMPENSATIONS = ["Paid", "Unpaid", "Equity only", "Other benefit"] as const;
export type Compensation = (typeof COMPENSATIONS)[number];

export const COMPENSATION: Record<Compensation, { swatch: string; definition: string }> = {
  Paid: {
    swatch: "#8FD3B6",
    definition:
      "Money is offered, such as a wage, fee or commission. The amount and terms are agreed directly with the founder.",
  },
  Unpaid: {
    swatch: "#ECE6DA",
    definition: "No payment is offered.",
  },
  "Equity only": {
    swatch: "#FDF0D5",
    definition:
      "No money now. A possible ownership share (equity) in the business or project, agreed directly with the founder.",
  },
  "Other benefit": {
    swatch: "#FCE9F1",
    definition: "Something other than money or ownership. Describe it in question 3.",
  },
};

/** Example titles by category, used as the title placeholder. */
export const TITLE_EXAMPLES: Record<Category, string> = {
  "Paid Work": "Part-time baker for weekend markets",
  Cofounders: "Technical cofounder for a halal meal-kit startup",
  Partnerships: "Local cafés to stock our cold brew",
  "Early Users": "Beta testers for a budgeting app",
  Customers: "Families looking for weekend Arabic classes",
  Support: "Mentor with retail experience",
  Other: "Volunteers for a community clean-up day",
};

/** Default text for an opportunity's response button. */
export const RESPOND_LABEL = "Respond to Opportunity";

export const NO_GUARANTEE =
  "Fursah House doesn't set or guarantee any payment, ownership or other benefit.";

export const STAGES = ["Idea", "Building", "Launched", "Growing"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE: Record<Stage, { color: string; soft: string; meaning: string }> = {
  Idea: {
    color: "#F6B43C",
    soft: "#FDF0D5",
    meaning: "Still an idea, being shaped and talked through.",
  },
  Building: { color: "#3A4BDB", soft: "#E4E7FB", meaning: "Being made. Not yet fully available." },
  Launched: { color: "#E5533D", soft: "#FBE1DB", meaning: "Available to use, buy or join." },
  Growing: { color: "#8FD3B6", soft: "#E3F5ED", meaning: "Established and expanding." },
};

export const STATUS_LABEL = { open: "Open", paused: "Paused", closed: "Closed" } as const;
export type OpportunityStatus = keyof typeof STATUS_LABEL;

/** The official contact address, used in the policies and on public pages. */
export const CONTACT_EMAIL = "hello@fursahhouse.com";

/** "Last updated" date of the Privacy Policy and Terms of Use. */
export const POLICY_DATE = "3 November 2026";

/** The permanent free-membership commitment, shown on the Join page and in the Terms. */
export const FREE_MEMBERSHIP = {
  title: "Free for founders, always",
  text: "Joining Fursah House as a founder is free and always will be. Your profile, projects, opportunities, being found in Explore and receiving responses never cost anything.",
  later:
    "We may one day offer optional paid extras, like more visibility or promotion. They'll always be optional, and nothing free today will become paid.",
} as const;

export const VERIFIED_NOTE =
  "Email verified. Fursah House has not independently verified this founder's identity.";

/** Background / text pairs for initials and monograms. */
export const TONES: ReadonlyArray<[bg: string, fg: string]> = [
  ["#F6B43C", "#1B1736"],
  ["#3A4BDB", "#FFFFFF"],
  ["#E5533D", "#1B1736"],
  ["#8FD3B6", "#1B1736"],
  ["#F2A7C3", "#1B1736"],
];

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w.match(/\p{L}/u)?.[0] ?? "")
    .filter(Boolean)
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

export function host(url: string): string {
  return url.replace(/^https?:\/\//i, "").split("/")[0];
}

/** Display form of a stored link: no scheme, no trailing slash. */
export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

export function firstSentence(text: string): string {
  const v = text.trim();
  const m = v.match(/^.*?[.!?](\s|$)/);
  return (m ? m[0] : v).trim();
}

/** Stable tone for a project monogram, derived from its id. */
export function toneFor(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % TONES.length;
}

export function formatDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
