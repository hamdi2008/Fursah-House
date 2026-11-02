import { STATUS_LABEL, type OpportunityStatus } from "@/lib/content";

// Why something is or isn't public, in admin words. `isPublic` comes from the public views
// themselves, so the label never claims "Public" for something visitors can't see.

export type Visibility = { label: string; tone: "public" | "hidden" | "review" | "muted" };
export type Held = null | "first" | "changes";

export type FounderState = {
  restricted: boolean;
  /** D2: the profile was removed by an admin (the account stays active). */
  profileRemoved: boolean;
  presenceHidden: boolean;
  deletionRequested: boolean;
};

export function itemVisibility(s: {
  publication: string;
  removed: boolean;
  held: Held;
  isPublic: boolean;
  status?: OpportunityStatus;
  founder: FounderState;
}): Visibility {
  if (s.publication === "never") return { label: "Draft", tone: "muted" };
  if (s.publication === "unpublished") return { label: "Unpublished by founder", tone: "muted" };
  if (s.removed) return { label: "Removed", tone: "hidden" };
  if (s.founder.restricted) return { label: "Hidden: account restricted", tone: "hidden" };
  if (s.founder.profileRemoved) return { label: "Hidden: profile removed", tone: "hidden" };
  if (s.founder.deletionRequested) return { label: "Hidden: deletion requested", tone: "muted" };
  if (s.founder.presenceHidden) return { label: "Hidden by founder", tone: "muted" };
  if (s.held === "first") return { label: "In review", tone: "review" };
  if (s.isPublic)
    return {
      label: s.status && s.status !== "open" ? `Public · ${STATUS_LABEL[s.status]}` : "Public",
      tone: "public",
    };
  return { label: "Hidden: profile not public", tone: "muted" };
}

export function founderVisibility(s: {
  hasProfile: boolean;
  held: Held;
  isPublic: boolean;
  founder: FounderState;
}): Visibility {
  if (s.founder.restricted) return { label: "Restricted", tone: "hidden" };
  if (s.founder.profileRemoved) return { label: "Profile removed", tone: "hidden" };
  if (s.founder.deletionRequested) return { label: "Deletion requested", tone: "muted" };
  if (!s.hasProfile) return { label: "Not published", tone: "muted" };
  if (s.founder.presenceHidden) return { label: "Hidden by founder", tone: "muted" };
  if (s.held === "first") return { label: "In review", tone: "review" };
  if (s.isPublic) return { label: "Public", tone: "public" };
  return { label: "Not public: no public items", tone: "muted" };
}

/** A hold on the live revision is a held first publication; on a newer one, held changes. */
export function heldKind(holdRevision: string | undefined, publishedRevision: string | null): Held {
  if (!holdRevision) return null;
  return holdRevision === publishedRevision ? "first" : "changes";
}
