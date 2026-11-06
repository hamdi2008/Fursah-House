// Client-side validation with the approved copy. The database re-checks everything that
// matters on publish (supabase/migrations/*_founders_and_publishing.sql uses the same patterns).

export const LIMITS = {
  name: 80,
  bio: 160,
  location: 80,
  url: 300,
  linkLabel: 40,
  links: 10,
  projectName: 80,
  shortDescription: 160,
  category: 60,
  about: 1200,
  title: 100,
  answer: 600,
  responseLabel: 40,
} as const;

export function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}

export function isUrl(v: string): boolean {
  return /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(v.trim());
}

export function normalizeUrl(v: string): string {
  const t = v.trim();
  if (!t) return "";
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export type Errors<K extends string> = Partial<Record<K, string>>;

export function hasErrors(errors: Errors<string>): boolean {
  return Object.values(errors).some(Boolean);
}

/** A founder link: website, social account, support or payment page, anything else. */
export type FounderLink = { label: string; url: string };

export type ProfileFields = {
  name: string;
  bio: string;
  location: string;
  links: FounderLink[];
};

/** Rows left completely empty are ignored (and not saved). */
export const filledLinks = (links: FounderLink[]) =>
  links.filter((l) => l.label.trim() || l.url.trim());

/** One message per link, by position; undefined when the link is fine. */
export function linkErrors(links: FounderLink[]): (string | undefined)[] {
  return links.map((l) =>
    !l.label.trim() && !l.url.trim()
      ? undefined
      : !l.url.trim()
        ? "Add the web address for this link."
        : !isUrl(l.url)
          ? "Enter a full web address, like example.com/you."
          : undefined,
  );
}

export function profileErrors(f: ProfileFields): Errors<keyof ProfileFields> {
  return {
    name: f.name.trim() ? undefined : "Add your name.",
    bio: !f.bio.trim()
      ? "Add a short bio. It’s needed to publish."
      : f.bio.length > LIMITS.bio
        ? "Keep your bio to 160 characters."
        : undefined,
    links: linkErrors(f.links).some(Boolean) ? "Fix the highlighted links." : undefined,
  };
}

export type ProjectFields = {
  name: string;
  shortDescription: string;
  stage: string;
  category: string;
  location: string;
  websiteUrl: string;
  about: string;
};

export function projectErrors(p: ProjectFields): Errors<keyof ProjectFields> {
  return {
    name: p.name.trim() ? undefined : "Add a business or project name.",
    shortDescription: p.shortDescription.trim() ? undefined : "Add a short description.",
    stage: p.stage ? undefined : "Choose a stage.",
    websiteUrl:
      p.websiteUrl.trim() && !isUrl(p.websiteUrl)
        ? "Enter a full web address, like example.com."
        : undefined,
  };
}

export type OpportunityFields = {
  projectId: string;
  title: string;
  category: string;
  what: string;
  involve: string;
  gain: string;
  compensation: string;
  locationType: string;
  locationText: string;
  deadline: string;
  responseType: "email" | "link";
  responseDestination: string;
  /** Optional button text; empty means "Respond to Opportunity". */
  responseLabel: string;
};

/**
 * `allowedEmails`: addresses this founder may show publicly: the login email plus any
 * alternative address verified through its emailed link.
 */
export function opportunityErrors(
  o: OpportunityFields,
  allowedEmails: string[],
): Errors<keyof OpportunityFields> {
  const d = o.responseDestination.trim();
  let resp: string | undefined;
  if (!d) resp = "Add an email address or link for responses.";
  else if (o.responseType === "email") {
    if (!isEmail(d)) resp = "Enter a full email address, like name@example.com.";
    else if (!allowedEmails.some((e) => e.toLowerCase() === d.toLowerCase()))
      resp = "Verify this address before publishing. We’ll email it a link.";
  } else if (!isUrl(d)) resp = "Enter a full web address, like forms.example.com/apply.";

  return {
    title: o.title.trim() ? undefined : "Add a title.",
    category: o.category ? undefined : "Choose a category.",
    what: o.what.trim() ? undefined : "Say what the opportunity is.",
    involve: o.involve.trim() ? undefined : "Describe what taking part involves.",
    gain: o.gain.trim() ? undefined : "Say what someone receives or gains.",
    compensation: o.compensation ? undefined : "Choose how this is compensated.",
    responseDestination: resp,
    responseLabel:
      o.responseLabel.trim().length > LIMITS.responseLabel
        ? `Keep the button text to ${LIMITS.responseLabel} characters.`
        : undefined,
  };
}

export const passwordError = (pw: string) =>
  pw.length >= 8 ? undefined : "Use at least 8 characters.";
export const emailError = (email: string) =>
  !email.trim()
    ? "Enter your email address."
    : isEmail(email)
      ? undefined
      : "Enter a full email address, like name@example.com.";
