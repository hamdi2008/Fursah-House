import type { Category, Compensation, Stage } from "@/lib/content";
import { publishedLinks } from "@/lib/data/mappers";
import type { PublicFounder, PublicOpportunity, PublicProject } from "@/lib/data/public";
import {
  isUrl,
  normalizeUrl,
  type OpportunityFields,
  type ProfileFields,
  type ProjectFields,
} from "@/lib/validation";

// Maps private drafts onto the public page shapes so previews use the real page components.

export function previewSlug(text: string, fallback: string) {
  const s = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return s || fallback;
}

const link = (v: string) => (v.trim() && isUrl(v) ? normalizeUrl(v) : "");

export function previewFounder(
  f: ProfileFields,
  avatarTone: number,
  slug?: string | null,
  photoUrl?: string | null,
): PublicFounder {
  return {
    id: "preview",
    slug: slug ?? previewSlug(f.name, "your-name"),
    name: f.name.trim() || "Your name",
    bio: f.bio.trim() || "Your short bio appears here.",
    location: f.location.trim(),
    links: publishedLinks(f.links.filter((l) => isUrl(l.url))),
    avatarTone,
    photoUrl,
  };
}

export function previewProject(
  id: string,
  p: ProjectFields,
  founderSlug: string,
  logoUrl?: string | null,
): PublicProject {
  return {
    id,
    slug: previewSlug(p.name, "your-project"),
    founderId: "preview",
    founderSlug,
    name: p.name.trim() || "Your business or project name",
    shortDescription: p.shortDescription.trim() || "Your short description appears here.",
    stage: (p.stage || "Idea") as Stage,
    category: p.category.trim(),
    location: p.location.trim(),
    websiteUrl: link(p.websiteUrl),
    about: p.about.trim(),
    logoUrl,
  };
}

export function previewOpportunity(
  id: string,
  o: OpportunityFields,
  founderSlug: string,
  project: PublicProject | null,
): PublicOpportunity {
  return {
    id,
    slug: previewSlug(o.title, "your-opportunity"),
    founderId: "preview",
    founderSlug,
    status: "open",
    title: o.title.trim() || "Your opportunity title",
    category: (o.category || "Other") as Category,
    what: o.what.trim() || "What the opportunity is appears here.",
    involve: o.involve.trim() || "What taking part involves appears here.",
    gain: o.gain.trim() || "What someone receives appears here.",
    compensation: (o.compensation || "") as Compensation,
    locationType: (o.locationType || null) as PublicOpportunity["locationType"],
    locationText: o.locationText.trim(),
    deadline: o.deadline || null,
    responseType: o.responseType,
    responseDestination:
      o.responseType === "link"
        ? link(o.responseDestination) || null
        : o.responseDestination.trim() || null,
    responseLabel: o.responseLabel.trim(),
    project: project
      ? {
          id: project.id,
          slug: project.slug,
          name: project.name,
          stage: project.stage,
          shortDescription: project.shortDescription,
        }
      : null,
  };
}
