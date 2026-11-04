import type { Database } from "@/lib/supabase/database.types";
import {
  filledLinks,
  normalizeUrl,
  type FounderLink,
  type OpportunityFields,
  type ProfileFields,
  type ProjectFields,
} from "@/lib/validation";

// Row → form-field mappings shared by onboarding and the dashboard, plus the comparisons that
// decide whether a published item has unpublished changes.

type Tables = Database["public"]["Tables"];
type ProfileRow = Pick<
  Tables["founder_profile_drafts"]["Row"],
  "name" | "bio" | "location" | "website_url" | "social_url" | "links"
>;
type ProjectRow = Pick<
  Tables["project_drafts"]["Row"],
  "name" | "short_description" | "stage" | "category" | "location" | "website_url" | "about"
>;
type OpportunityRow = Pick<
  Tables["opportunity_drafts"]["Row"],
  | "project_id"
  | "title"
  | "category"
  | "what"
  | "involve"
  | "gain"
  | "compensation"
  | "location_type"
  | "location_text"
  | "deadline"
  | "response_type"
  | "response_destination"
  | "response_label"
>;

/**
 * A profile's links. Profiles published before custom links had a fixed Website and Social link
 * instead; those are shown as the first two links.
 */
export function storedLinks(r: {
  links: unknown;
  website_url: string | null;
  social_url: string | null;
}): FounderLink[] {
  const links = Array.isArray(r.links)
    ? (r.links as Partial<FounderLink>[]).map((l) => ({
        label: typeof l?.label === "string" ? l.label : "",
        url: typeof l?.url === "string" ? l.url : "",
      }))
    : [];
  if (links.length) return links;
  return [
    r.website_url ? { label: "Website", url: r.website_url } : null,
    r.social_url ? { label: "Social", url: r.social_url } : null,
  ].filter((x): x is FounderLink => !!x);
}

export const profileFields = (r: ProfileRow): ProfileFields => ({
  name: r.name,
  bio: r.bio,
  location: r.location,
  links: storedLinks(r),
});

/** What publishing stores: empty rows dropped, text trimmed, addresses normalised. */
export const publishedLinks = (links: FounderLink[]): FounderLink[] =>
  filledLinks(links)
    .filter((l) => l.url.trim())
    .map((l) => ({ label: l.label.trim(), url: normalizeUrl(l.url) }));

const sameLinks = (a: FounderLink[], b: FounderLink[]) =>
  JSON.stringify(publishedLinks(a)) === JSON.stringify(b);

export const projectFields = (r: ProjectRow): ProjectFields => ({
  name: r.name,
  shortDescription: r.short_description,
  stage: r.stage ?? "",
  category: r.category,
  location: r.location,
  websiteUrl: r.website_url,
  about: r.about,
});

export const opportunityFields = (r: OpportunityRow): OpportunityFields => ({
  projectId: r.project_id ?? "",
  title: r.title,
  category: r.category ?? "",
  what: r.what,
  involve: r.involve,
  gain: r.gain,
  compensation: r.compensation ?? "",
  locationType: r.location_type ?? "",
  locationText: r.location_text,
  deadline: r.deadline ?? "",
  responseType: r.response_type === "link" ? "link" : "email",
  responseDestination: r.response_destination,
  responseLabel: r.response_label,
});

// The database trims text and normalises links when publishing; compare the same way.
const t = (s: string) => s.trim();
const u = (s: string) => normalizeUrl(s);

export function profileChanged(
  d: ProfileFields,
  p: ProfileFields,
  dPhoto: string | null,
  pPhoto: string | null,
) {
  return (
    t(d.name) !== p.name ||
    t(d.bio) !== p.bio ||
    t(d.location) !== p.location ||
    !sameLinks(d.links, p.links) ||
    (dPhoto ?? null) !== (pPhoto ?? null)
  );
}

export function projectChanged(
  d: ProjectFields,
  p: ProjectFields,
  dLogo: string | null,
  pLogo: string | null,
) {
  return (
    t(d.name) !== p.name ||
    t(d.shortDescription) !== p.shortDescription ||
    d.stage !== p.stage ||
    t(d.category) !== p.category ||
    t(d.location) !== p.location ||
    u(d.websiteUrl) !== p.websiteUrl ||
    t(d.about) !== p.about ||
    (dLogo ?? null) !== (pLogo ?? null)
  );
}

export function opportunityChanged(d: OpportunityFields, p: OpportunityFields) {
  const dest =
    d.responseType === "link" ? u(d.responseDestination) : t(d.responseDestination).toLowerCase();
  const loc = d.locationType === "in_person" ? t(d.locationText) : "";
  return (
    d.projectId !== p.projectId ||
    t(d.title) !== p.title ||
    d.category !== p.category ||
    t(d.what) !== p.what ||
    t(d.involve) !== p.involve ||
    t(d.gain) !== p.gain ||
    d.compensation !== p.compensation ||
    d.locationType !== p.locationType ||
    loc !== p.locationText ||
    d.deadline !== p.deadline ||
    d.responseType !== p.responseType ||
    dest !== p.responseDestination ||
    t(d.responseLabel) !== p.responseLabel
  );
}
